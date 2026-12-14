package work.digitaloffice.common;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

class BusinessDatesTest {

    @AfterEach
    void reset() {
        BusinessDates.useClock(Clock.system(BusinessDates.ZONE));
    }

    @Test
    void defaultZoneIsIndia() {
        assertThat(BusinessDates.ZONE).isEqualTo(ZoneId.of("Asia/Kolkata"));
    }

    @Test
    void lateNightUtcIsAlreadyTomorrowInIndia() {
        // 2026-03-31 20:00 UTC = 2026-04-01 01:30 IST: new financial year in India, still March in UTC
        BusinessDates.useClock(Clock.fixed(Instant.parse("2026-03-31T20:00:00Z"), BusinessDates.ZONE));
        assertThat(BusinessDates.today()).hasToString("2026-04-01");
        assertThat(BusinessDates.thisMonth()).hasToString("2026-04");
    }

    @Test
    void earlyMorningUtcIsSameDayInIndia() {
        BusinessDates.useClock(Clock.fixed(Instant.parse("2026-12-11T03:00:00Z"), BusinessDates.ZONE));
        assertThat(BusinessDates.today()).hasToString("2026-12-11");
    }
}
