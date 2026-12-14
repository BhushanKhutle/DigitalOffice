package work.digitaloffice.auth;

import jakarta.annotation.PostConstruct;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentLinkedDeque;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import work.digitaloffice.config.AppProperties;

/**
 * Sends account emails (verification, password reset) over SMTP.
 *
 * - SMTP configured (SMTP_HOST): real email.
 * - Not configured on a DEV instance: the email (including the link) is written to the backend log and kept in
 *   a small in-memory outbox (GET /api/auth/dev/outbox, dev only) so the flows can be tested without SMTP.
 * - Not configured in production: a warning is logged; the link is NOT logged.
 *
 * Mail is sent after the database transaction commits and failures are logged, never thrown,
 * so a mail outage never blocks sign-up or loses data.
 */
@Service
public class MailService {

    private static final Logger log = LoggerFactory.getLogger(MailService.class);

    private final ObjectProvider<JavaMailSender> sender;
    private final AppProperties props;
    private final String host;
    private final String from;
    private final String publicUrl;
    private final Deque<Map<String, String>> devOutbox = new ConcurrentLinkedDeque<>();

    public MailService(ObjectProvider<JavaMailSender> sender, AppProperties props,
                       @Value("${spring.mail.host:}") String host,
                       @Value("${spring.mail.username:}") String username,
                       @Value("${app.mail.from:}") String from,
                       @Value("${app.public-url:}") String publicUrl) {
        this.sender = sender;
        this.props = props;
        this.host = host == null ? "" : host.trim();
        this.from = from != null && !from.isBlank() ? from.trim() : username == null ? "" : username.trim();
        this.publicUrl = publicUrl == null ? "" : publicUrl.trim();
    }

    @PostConstruct
    void report() {
        if (enabled()) {
            log.info("Email: SMTP {} configured, links point to {}", host, link(""));
        } else if (props.isDev()) {
            log.warn("Email: SMTP not configured - verification / reset emails are written to this log (dev only).");
        } else {
            log.warn("Email: SMTP not configured - verification and password-reset emails cannot be sent. "
                    + "Set SMTP_HOST, SMTP_USERNAME, SMTP_PASSWORD, MAIL_FROM and APP_PUBLIC_URL.");
        }
    }

    public boolean enabled() {
        return !host.isBlank() && sender.getIfAvailable() != null;
    }

    /** Absolute link into the web app (APP_PUBLIC_URL, else the first CORS origin). */
    public String link(String pathAndQuery) {
        String base = publicUrl;
        if (base.isBlank() && props.cors() != null && props.cors().allowedOrigins() != null && !props.cors().allowedOrigins().isEmpty()) {
            base = props.cors().allowedOrigins().get(0).trim();
        }
        while (base.endsWith("/")) base = base.substring(0, base.length() - 1);
        return base + pathAndQuery;
    }

    /** Sends after the current transaction commits (or immediately when there is none). Never throws. */
    public void sendAfterCommit(String to, String subject, String text) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    send(to, subject, text);
                }
            });
        } else {
            send(to, subject, text);
        }
    }

    void send(String to, String subject, String text) {
        if (enabled()) {
            try {
                SimpleMailMessage m = new SimpleMailMessage();
                if (!from.isBlank()) m.setFrom(from);
                m.setTo(to);
                m.setSubject(subject);
                m.setText(text);
                sender.getObject().send(m);
                log.info("Email sent to {} ({})", mask(to), subject);
            } catch (MailException | IllegalStateException e) {
                log.warn("Email to {} could not be sent: {}", mask(to), e.getMessage());
            }
        } else if (props.isDev()) {
            log.warn("[DEV EMAIL - not sent, no SMTP] To: {} | Subject: {}\n{}", to, subject, text);
            Map<String, String> m = new LinkedHashMap<>();
            m.put("to", to.toLowerCase(Locale.ROOT));
            m.put("subject", subject);
            m.put("text", text);
            m.put("at", Instant.now().toString());
            devOutbox.addFirst(m);
            while (devOutbox.size() > 50) devOutbox.pollLast();
        } else {
            log.warn("Email to {} not sent: SMTP is not configured", mask(to));
        }
    }

    /** DEV only: emails that would have been sent (newest first). */
    public List<Map<String, String>> devOutbox(String to) {
        String t = to == null ? "" : to.trim().toLowerCase(Locale.ROOT);
        List<Map<String, String>> out = new ArrayList<>();
        for (Map<String, String> m : devOutbox) if (t.isEmpty() || t.equals(m.get("to"))) out.add(m);
        return out;
    }

    static String mask(String email) {
        if (email == null) return "?";
        int at = email.indexOf('@');
        return at <= 1 ? "***" + email.substring(Math.max(at, 0)) : email.charAt(0) + "***" + email.substring(at);
    }
}
