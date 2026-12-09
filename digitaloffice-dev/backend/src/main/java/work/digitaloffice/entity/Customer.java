package work.digitaloffice.entity;
import jakarta.persistence.*; import jakarta.validation.constraints.*; import java.time.Instant;
@Entity @Table(name="customers")
public class Customer {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @NotBlank @Column(nullable=false) private String name;
 @Email private String email; private String phone; private String gstin; private String address;
 @Column(name="created_at",nullable=false,updatable=false) private Instant createdAt=Instant.now();
 public Long getId(){return id;} public String getName(){return name;} public void setName(String v){name=v;} public String getEmail(){return email;} public void setEmail(String v){email=v;} public String getPhone(){return phone;} public void setPhone(String v){phone=v;} public String getGstin(){return gstin;} public void setGstin(String v){gstin=v;} public String getAddress(){return address;} public void setAddress(String v){address=v;} public Instant getCreatedAt(){return createdAt;}
}
