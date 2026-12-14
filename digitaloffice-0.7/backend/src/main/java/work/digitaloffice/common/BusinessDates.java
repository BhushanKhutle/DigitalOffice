package work.digitaloffice.common;

import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;

/**
 * Business calendar. "Today", financial years, overdue days and attendance dates are Indian business days
 * (Asia/Kolkata), regardless of the server or database clock (containers run in UTC).
 * Timestamps (created_at, updated_at) stay timestamptz = absolute instants, stored in UTC and shown in the
 * browser's local time.
 */
public final class BusinessDates {

    public static final ZoneId ZONE = ZoneId.of(System.getProperty("app.business-zone",
            System.getenv().getOrDefault("BUSINESS_TIMEZONE", "Asia/Kolkata")));

    private static Clock clock = Clock.system(ZONE);

    private BusinessDates() {}

    public static LocalDate today() {
        return LocalDate.now(clock);
    }

    public static YearMonth thisMonth() {
        return YearMonth.now(clock);
    }

    /** For tests only. */
    static void useClock(Clock c) {
        clock = c;
    }
}
