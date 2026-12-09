package work.digitaloffice.controller;

import work.digitaloffice.entity.*;
import work.digitaloffice.repository.*;
import jakarta.persistence.EntityManager;
import jakarta.transaction.Transactional;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.math.*;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.*;
import java.io.ByteArrayOutputStream;

@RestController
@RequestMapping("/api/invoices")
public class InvoiceController {
    private static final int MONEY_SCALE = 2;
    private static final RoundingMode ROUNDING = RoundingMode.HALF_UP;
    private final InvoiceRepository invoices;
    private final CustomerRepository customers;
    private final ProductRepository products;
    private final EntityManager entityManager;

    public InvoiceController(InvoiceRepository invoices, CustomerRepository customers,
                             ProductRepository products, EntityManager entityManager) {
        this.invoices=invoices; this.customers=customers; this.products=products; this.entityManager=entityManager;
    }

    public record LineRequest(@NotNull Long productId, @NotNull @DecimalMin("0.001") BigDecimal quantity,
                              @NotNull @DecimalMin("0") @DecimalMax("100") BigDecimal discountPercent,
                              @NotNull @DecimalMin("0") @DecimalMax("100") BigDecimal taxRate) {}
    public record CreateInvoiceRequest(@NotBlank String sellerName, String sellerGstin,
            @NotBlank @Pattern(regexp="[0-9]{2}") String sellerStateCode,
            @NotBlank @Pattern(regexp="[0-9]{2}") String buyerStateCode,
            @NotNull Long customerId, @NotNull LocalDate invoiceDate,
            @NotEmpty List<@Valid LineRequest> items) {}
    public record ItemResponse(Long id, Long productId, String productName, String sku,
            BigDecimal quantity, BigDecimal unitPrice, BigDecimal discountPercent, BigDecimal taxRate,
            BigDecimal taxableAmount, BigDecimal cgstAmount, BigDecimal sgstAmount,
            BigDecimal igstAmount, BigDecimal totalAmount) {}
    public record InvoiceResponse(Long id, String invoiceNumber, LocalDate invoiceDate,
            String sellerName, String sellerGstin, String sellerStateCode, String buyerStateCode,
            Long customerId, String customerName, String customerGstin, String customerAddress,
            BigDecimal subtotal, BigDecimal discountTotal, BigDecimal cgstTotal, BigDecimal sgstTotal,
            BigDecimal igstTotal, BigDecimal grandTotal, String status, List<ItemResponse> items) {}

    @GetMapping
    public List<InvoiceResponse> all() {
        return invoices.findAllByOrderByInvoiceDateDescIdDesc().stream().map(this::toResponse).toList();
    }

    @GetMapping("/{id}")
    public InvoiceResponse get(@PathVariable Long id) { return toResponse(find(id)); }

    @PostMapping
    @Transactional
    public ResponseEntity<InvoiceResponse> create(@Valid @RequestBody CreateInvoiceRequest req) {
        Customer customer = customers.findById(req.customerId())
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Customer not found"));
        if (req.items()==null || req.items().isEmpty()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"At least one invoice item is required");
        Invoice invoice = new Invoice();
        long sequence = ((Number)entityManager.createNativeQuery("select nextval('invoice_number_seq')").getSingleResult()).longValue();
        invoice.setInvoiceNumber(String.format(Locale.ROOT,"DO-%d-%06d",req.invoiceDate().getYear(),sequence));
        invoice.setInvoiceDate(req.invoiceDate()); invoice.setSellerName(req.sellerName().trim());
        invoice.setSellerGstin(blankToNull(req.sellerGstin())); invoice.setSellerStateCode(req.sellerStateCode());
        invoice.setBuyerStateCode(req.buyerStateCode()); invoice.setCustomerId(customer.getId());
        invoice.setCustomerName(customer.getName()); invoice.setCustomerGstin(customer.getGstin());
        invoice.setCustomerAddress(customer.getAddress());
        boolean intraState = req.sellerStateCode().equals(req.buyerStateCode());
        BigDecimal subtotal=zero(), discountTotal=zero(), cgstTotal=zero(), sgstTotal=zero(), igstTotal=zero();
        for (LineRequest line : req.items()) {
            if (line.quantity()==null || line.quantity().signum()<=0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Quantity must be greater than zero");
            Product product=products.findById(line.productId()).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Product not found: "+line.productId()));
            BigDecimal qty=line.quantity().setScale(3,ROUNDING), rate=product.getUnitPrice();
            BigDecimal gross=rate.multiply(qty).setScale(2,ROUNDING);
            BigDecimal discount=gross.multiply(line.discountPercent()).divide(new BigDecimal("100"),2,ROUNDING);
            BigDecimal taxable=gross.subtract(discount).setScale(2,ROUNDING);
            BigDecimal tax=taxable.multiply(line.taxRate()).divide(new BigDecimal("100"),2,ROUNDING);
            BigDecimal cgst=intraState?tax.divide(new BigDecimal("2"),2,ROUNDING):zero();
            BigDecimal sgst=intraState?tax.subtract(cgst):zero();
            BigDecimal igst=intraState?zero():tax;
            InvoiceItem item=new InvoiceItem(); item.setProductId(product.getId()); item.setProductName(product.getName()); item.setSku(product.getSku());
            item.setQuantity(qty); item.setUnitPrice(rate); item.setDiscountPercent(line.discountPercent()); item.setTaxRate(line.taxRate());
            item.setTaxableAmount(taxable); item.setCgstAmount(cgst); item.setSgstAmount(sgst); item.setIgstAmount(igst);
            item.setTotalAmount(taxable.add(tax).setScale(2,ROUNDING)); invoice.addItem(item);
            subtotal=subtotal.add(gross); discountTotal=discountTotal.add(discount); cgstTotal=cgstTotal.add(cgst); sgstTotal=sgstTotal.add(sgst); igstTotal=igstTotal.add(igst);
        }
        invoice.setSubtotal(subtotal.setScale(2,ROUNDING)); invoice.setDiscountTotal(discountTotal.setScale(2,ROUNDING));
        invoice.setCgstTotal(cgstTotal.setScale(2,ROUNDING)); invoice.setSgstTotal(sgstTotal.setScale(2,ROUNDING)); invoice.setIgstTotal(igstTotal.setScale(2,ROUNDING));
        invoice.setGrandTotal(subtotal.subtract(discountTotal).add(cgstTotal).add(sgstTotal).add(igstTotal).setScale(2,ROUNDING));
        Invoice saved=invoices.save(invoice);
        return ResponseEntity.status(HttpStatus.CREATED).body(toResponse(saved));
    }

    @PatchMapping("/{id}/status")
    @Transactional
    public InvoiceResponse updateStatus(@PathVariable Long id, @RequestBody Map<String,String> body) {
        String status=body.getOrDefault("status","").toUpperCase(Locale.ROOT);
        if (!List.of("UNPAID","PAID","PARTIALLY_PAID","CANCELLED").contains(status)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid invoice status");
        Invoice invoice=find(id); invoice.setStatus(status); return toResponse(invoices.save(invoice));
    }

    @GetMapping(value="/{id}/pdf", produces=MediaType.APPLICATION_PDF_VALUE)
    public ResponseEntity<byte[]> pdf(@PathVariable Long id) {
        Invoice invoice=find(id);
        byte[] bytes=makePdf(invoice);
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_PDF)
            .header(HttpHeaders.CONTENT_DISPOSITION,"attachment; filename=\""+invoice.getInvoiceNumber()+".pdf\"")
            .body(bytes);
    }

    private Invoice find(Long id) { return invoices.findById(id).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Invoice not found")); }
    private BigDecimal zero(){return BigDecimal.ZERO.setScale(2,ROUNDING);}
    private String blankToNull(String s){return s==null||s.isBlank()?null:s.trim();}
    private InvoiceResponse toResponse(Invoice x) {
        List<ItemResponse> items=x.getItems().stream().map(i->new ItemResponse(i.getId(),i.getProductId(),i.getProductName(),i.getSku(),i.getQuantity(),i.getUnitPrice(),i.getDiscountPercent(),i.getTaxRate(),i.getTaxableAmount(),i.getCgstAmount(),i.getSgstAmount(),i.getIgstAmount(),i.getTotalAmount())).toList();
        return new InvoiceResponse(x.getId(),x.getInvoiceNumber(),x.getInvoiceDate(),x.getSellerName(),x.getSellerGstin(),x.getSellerStateCode(),x.getBuyerStateCode(),x.getCustomerId(),x.getCustomerName(),x.getCustomerGstin(),x.getCustomerAddress(),x.getSubtotal(),x.getDiscountTotal(),x.getCgstTotal(),x.getSgstTotal(),x.getIgstTotal(),x.getGrandTotal(),x.getStatus(),items);
    }

    // Small dependency-free, single-page PDF for MVP invoices. Non-ASCII characters are transliterated.
    private byte[] makePdf(Invoice x) {
        List<String> lines=new ArrayList<>();
        lines.add("DIGITAL OFFICE - TAX INVOICE"); lines.add("Invoice: "+x.getInvoiceNumber()+"    Date: "+x.getInvoiceDate());
        lines.add("Supplier: "+x.getSellerName()); lines.add("Supplier GSTIN: "+orDash(x.getSellerGstin())+"    State: "+x.getSellerStateCode());
        lines.add("Bill To: "+x.getCustomerName()); lines.add("Customer GSTIN: "+orDash(x.getCustomerGstin()));
        lines.add("Place of Supply State Code: "+x.getBuyerStateCode()); lines.add("------------------------------------------------------------");
        lines.add("Item                         Qty    Rate     Tax%   Amount");
        for(InvoiceItem i:x.getItems()) lines.add(trim(i.getProductName(),26)+"  "+i.getQuantity().toPlainString()+"  "+i.getUnitPrice()+"  "+i.getTaxRate()+"  "+i.getTotalAmount());
        lines.add("------------------------------------------------------------");
        lines.add("Subtotal: Rs "+x.getSubtotal()); lines.add("Discount: Rs "+x.getDiscountTotal());
        lines.add("CGST: Rs "+x.getCgstTotal()+"    SGST: Rs "+x.getSgstTotal()+"    IGST: Rs "+x.getIgstTotal());
        lines.add("GRAND TOTAL: Rs "+x.getGrandTotal()); lines.add("Status: "+x.getStatus());
        lines.add("Generated by DigitalOffice.work. Verify tax details before issue.");
        StringBuilder stream=new StringBuilder("BT\n/F1 10 Tf\n50 790 Td\n14 TL\n");
        for(String line:lines) stream.append("(").append(pdfEscape(ascii(line))).append(") Tj T*\n");
        stream.append("ET");
        byte[] content=stream.toString().getBytes(StandardCharsets.ISO_8859_1);
        List<byte[]> objects=new ArrayList<>();
        objects.add(bytes("<< /Type /Catalog /Pages 2 0 R >>"));
        objects.add(bytes("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"));
        objects.add(bytes("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>"));
        objects.add(bytes("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"));
        ByteArrayOutputStream streamObj=new ByteArrayOutputStream();
        try { streamObj.write(bytes("<< /Length "+content.length+" >>\nstream\n")); streamObj.write(content); streamObj.write(bytes("\nendstream")); } catch(Exception e){throw new IllegalStateException(e);}
        objects.add(streamObj.toByteArray());
        ByteArrayOutputStream out=new ByteArrayOutputStream();
        try {
            out.write(bytes("%PDF-1.4\n%DOFF\n")); List<Integer> offsets=new ArrayList<>(); offsets.add(0);
            for(int i=0;i<objects.size();i++){offsets.add(out.size());out.write(bytes((i+1)+" 0 obj\n"));out.write(objects.get(i));out.write(bytes("\nendobj\n"));}
            int xref=out.size();out.write(bytes("xref\n0 "+(objects.size()+1)+"\n0000000000 65535 f \n"));
            for(int i=1;i<offsets.size();i++)out.write(bytes(String.format(Locale.ROOT,"%010d 00000 n \n",offsets.get(i))));
            out.write(bytes("trailer\n<< /Size "+(objects.size()+1)+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF"));
        } catch(Exception e){throw new IllegalStateException(e);}
        return out.toByteArray();
    }
    private byte[] bytes(String s){return s.getBytes(StandardCharsets.ISO_8859_1);}
    private String ascii(String s){return s.replaceAll("[^\\x20-\\x7E]","?");}
    private String pdfEscape(String s){return s.replace("\\","\\\\").replace("(","\\(").replace(")","\\)");}
    private String orDash(String s){return s==null||s.isBlank()?"-":s;}
    private String trim(String s,int n){return s.length()>n?s.substring(0,n-1)+"~":String.format(Locale.ROOT,"%-"+n+"s",s);}
}
