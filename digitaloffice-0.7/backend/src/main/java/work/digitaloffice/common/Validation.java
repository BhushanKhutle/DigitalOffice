package work.digitaloffice.common;

public final class Validation {

    private Validation() {}

    /** GSTIN format (15 chars). Empty string allowed so optional form fields pass. */
    public static final String GSTIN_OR_EMPTY = "^$|^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$";

    public static final String STATE_CODE = "^[0-9]{2}$";
    public static final String STATE_CODE_OR_EMPTY = "^$|^[0-9]{2}$";

    public static String blankToNull(String s) {
        if (s == null) return null;
        String t = s.trim();
        return t.isEmpty() ? null : t;
    }

    public static String upperOrNull(String s) {
        String t = blankToNull(s);
        return t == null ? null : t.toUpperCase();
    }
}
