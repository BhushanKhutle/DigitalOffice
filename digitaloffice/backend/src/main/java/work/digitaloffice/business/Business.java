package work.digitaloffice.business;

import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;
import work.digitaloffice.common.BaseEntity;

@Entity
@Table(name = "do_businesses")
@Getter
@Setter
public class Business extends BaseEntity {

    private String name;
    private String legalName;
    private String gstin;
    private String stateCode;
    private String addressLine1;
    private String addressLine2;
    private String city;
    private String pincode;
    private String phone;
    private String email;
    private String invoicePrefix = "INV";
    private String bankDetails;
}
