package work.digitaloffice;

import java.util.TimeZone;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.security.servlet.UserDetailsServiceAutoConfiguration;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import work.digitaloffice.common.BusinessDates;

@SpringBootApplication(exclude = UserDetailsServiceAutoConfiguration.class)
@ConfigurationPropertiesScan
public class DigitalOfficeApplication {

    public static void main(String[] args) {
        // Indian business calendar for every LocalDate.now()/YearMonth.now() (invoice dates, financial year,
        // attendance "today", salary month). Timestamps remain absolute instants (timestamptz, UTC in the DB:
        // hibernate.jdbc.time_zone=UTC), so stored data is unaffected.
        TimeZone.setDefault(TimeZone.getTimeZone(BusinessDates.ZONE));
        SpringApplication.run(DigitalOfficeApplication.class, args);
    }
}
