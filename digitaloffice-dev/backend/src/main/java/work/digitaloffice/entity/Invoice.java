package work.digitaloffice.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "invoices")
public class Invoice {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name="invoice_number", nullable=false, unique=true, length=40)
    private String invoiceNumber;
    @Column(name="invoice_date", nullable=false)
    private LocalDate invoiceDate;
    @Column(name="seller_name", nullable=false, length=180)
    private String sellerName;
    @Column(name="seller_gstin", length=20)
    private String sellerGstin;
    @Column(name="seller_state_code", nullable=false, length=2)
    private String sellerStateCode;
    @Column(name="buyer_state_code", nullable=false, length=2)
    private String buyerStateCode;
    @Column(name="customer_id")
    private Long customerId;
    @Column(name="customer_name", nullable=false, length=180)
    private String customerName;
    @Column(name="customer_gstin", length=20)
    private String customerGstin;
    @Column(name="customer_address")
    private String customerAddress;
    @Column(nullable=false, precision=14, scale=2)
    private BigDecimal subtotal;
    @Column(name="discount_total", nullable=false, precision=14, scale=2)
    private BigDecimal discountTotal;
    @Column(name="cgst_total", nullable=false, precision=14, scale=2)
    private BigDecimal cgstTotal;
    @Column(name="sgst_total", nullable=false, precision=14, scale=2)
    private BigDecimal sgstTotal;
    @Column(name="igst_total", nullable=false, precision=14, scale=2)
    private BigDecimal igstTotal;
    @Column(name="grand_total", nullable=false, precision=14, scale=2)
    private BigDecimal grandTotal;
    @Column(nullable=false, length=20)
    private String status = "UNPAID";
    @Column(name="created_at", nullable=false, updatable=false)
    private Instant createdAt = Instant.now();
    @OneToMany(mappedBy="invoice", cascade=CascadeType.ALL, orphanRemoval=true)
    private List<InvoiceItem> items = new ArrayList<>();

    public void addItem(InvoiceItem item) { items.add(item); item.setInvoice(this); }
    public Long getId(){return id;} public String getInvoiceNumber(){return invoiceNumber;} public void setInvoiceNumber(String v){invoiceNumber=v;}
    public LocalDate getInvoiceDate(){return invoiceDate;} public void setInvoiceDate(LocalDate v){invoiceDate=v;}
    public String getSellerName(){return sellerName;} public void setSellerName(String v){sellerName=v;}
    public String getSellerGstin(){return sellerGstin;} public void setSellerGstin(String v){sellerGstin=v;}
    public String getSellerStateCode(){return sellerStateCode;} public void setSellerStateCode(String v){sellerStateCode=v;}
    public String getBuyerStateCode(){return buyerStateCode;} public void setBuyerStateCode(String v){buyerStateCode=v;}
    public Long getCustomerId(){return customerId;} public void setCustomerId(Long v){customerId=v;}
    public String getCustomerName(){return customerName;} public void setCustomerName(String v){customerName=v;}
    public String getCustomerGstin(){return customerGstin;} public void setCustomerGstin(String v){customerGstin=v;}
    public String getCustomerAddress(){return customerAddress;} public void setCustomerAddress(String v){customerAddress=v;}
    public BigDecimal getSubtotal(){return subtotal;} public void setSubtotal(BigDecimal v){subtotal=v;}
    public BigDecimal getDiscountTotal(){return discountTotal;} public void setDiscountTotal(BigDecimal v){discountTotal=v;}
    public BigDecimal getCgstTotal(){return cgstTotal;} public void setCgstTotal(BigDecimal v){cgstTotal=v;}
    public BigDecimal getSgstTotal(){return sgstTotal;} public void setSgstTotal(BigDecimal v){sgstTotal=v;}
    public BigDecimal getIgstTotal(){return igstTotal;} public void setIgstTotal(BigDecimal v){igstTotal=v;}
    public BigDecimal getGrandTotal(){return grandTotal;} public void setGrandTotal(BigDecimal v){grandTotal=v;}
    public String getStatus(){return status;} public void setStatus(String v){status=v;}
    public Instant getCreatedAt(){return createdAt;} public List<InvoiceItem> getItems(){return items;}
}
