package work.digitaloffice.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;

@Entity
@Table(name="invoice_items")
public class InvoiceItem {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY)
    private Long id;
    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="invoice_id", nullable=false)
    private Invoice invoice;
    @Column(name="product_id") private Long productId;
    @Column(name="product_name", nullable=false, length=180) private String productName;
    @Column(length=80) private String sku;
    @Column(nullable=false, precision=12, scale=3) private BigDecimal quantity;
    @Column(name="unit_price", nullable=false, precision=14, scale=2) private BigDecimal unitPrice;
    @Column(name="discount_percent", nullable=false, precision=5, scale=2) private BigDecimal discountPercent;
    @Column(name="tax_rate", nullable=false, precision=5, scale=2) private BigDecimal taxRate;
    @Column(name="taxable_amount", nullable=false, precision=14, scale=2) private BigDecimal taxableAmount;
    @Column(name="cgst_amount", nullable=false, precision=14, scale=2) private BigDecimal cgstAmount;
    @Column(name="sgst_amount", nullable=false, precision=14, scale=2) private BigDecimal sgstAmount;
    @Column(name="igst_amount", nullable=false, precision=14, scale=2) private BigDecimal igstAmount;
    @Column(name="total_amount", nullable=false, precision=14, scale=2) private BigDecimal totalAmount;

    public void setInvoice(Invoice v){invoice=v;} public Long getId(){return id;}
    public Long getProductId(){return productId;} public void setProductId(Long v){productId=v;}
    public String getProductName(){return productName;} public void setProductName(String v){productName=v;}
    public String getSku(){return sku;} public void setSku(String v){sku=v;}
    public BigDecimal getQuantity(){return quantity;} public void setQuantity(BigDecimal v){quantity=v;}
    public BigDecimal getUnitPrice(){return unitPrice;} public void setUnitPrice(BigDecimal v){unitPrice=v;}
    public BigDecimal getDiscountPercent(){return discountPercent;} public void setDiscountPercent(BigDecimal v){discountPercent=v;}
    public BigDecimal getTaxRate(){return taxRate;} public void setTaxRate(BigDecimal v){taxRate=v;}
    public BigDecimal getTaxableAmount(){return taxableAmount;} public void setTaxableAmount(BigDecimal v){taxableAmount=v;}
    public BigDecimal getCgstAmount(){return cgstAmount;} public void setCgstAmount(BigDecimal v){cgstAmount=v;}
    public BigDecimal getSgstAmount(){return sgstAmount;} public void setSgstAmount(BigDecimal v){sgstAmount=v;}
    public BigDecimal getIgstAmount(){return igstAmount;} public void setIgstAmount(BigDecimal v){igstAmount=v;}
    public BigDecimal getTotalAmount(){return totalAmount;} public void setTotalAmount(BigDecimal v){totalAmount=v;}
}
