package com.moviebooking.service;

import com.moviebooking.repository.BookingRepository;
import java.math.BigDecimal;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.javamail.*;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.util.HtmlUtils;

@Service
public class EmailService {
    private final JdbcTemplate db;
    private final BookingRepository bookings;
    private final TicketService tickets;
    private final JavaMailSender mail;
    private final String from;

    public EmailService(JdbcTemplate db, BookingRepository bookings, TicketService tickets,
                        JavaMailSender mail, @Value("${SMTP_FROM:}") String from) {
        this.db = db;
        this.bookings = bookings;
        this.tickets = tickets;
        this.mail = mail;
        this.from = from;
    }

    // A separate connection can only see committed confirmations. Claim before sending.
    @Scheduled(fixedDelayString = "${app.email-delay:3000}")
    public void deliver() {
        var ids = db.queryForList("""
                UPDATE email_deliveries SET claimed_at=now() WHERE booking_id=(
                    SELECT booking_id FROM email_deliveries WHERE claimed_at IS NULL
                    ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED)
                RETURNING booking_id
                """, String.class);
        if (ids.isEmpty()) return;
        String id = ids.get(0);
        String status = "FAILED";
        try {
            if (from.isBlank() || (mail instanceof JavaMailSenderImpl sender && sender.getHost() == null)) {
                throw new IllegalStateException("SMTP unconfigured");
            }
            var recipient = db.queryForMap("""
                    SELECT u.id,u.email FROM users u JOIN bookings b ON b.user_id=u.id WHERE b.id=?
                    """, id);
            String user = (String) recipient.get("id");
            var b = bookings.details(user, id).get(0);
            var message = mail.createMimeMessage();
            var helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setFrom(from);
            helper.setTo((String) recipient.get("email"));
            helper.setSubject("Movie Booking Demo | Your confirmed cinema ticket");
            helper.setText("""
                    <div style="font-family:Arial;color:#102039;max-width:560px">
                    <h3 style="background:#102039;color:#73efc4;padding:18px">MOVIE BOOKING / CONFIRMED</h3>
                    <h2>%s</h2><p>%s &middot; %s<br>%s</p>
                    <p><b>Seats</b> %s<br><b>Simulated payment</b> INR %s<br><b>Booking ID</b> %s</p>
                    <p>Demo only. No money was charged. Your QR code is in the attached PDF.</p></div>
                    """.formatted(HtmlUtils.htmlEscape(b.title()), HtmlUtils.htmlEscape(b.theatre()),
                    HtmlUtils.htmlEscape(b.screen()), TicketRenderer.DATE.format(b.startsAt()),
                    HtmlUtils.htmlEscape(String.join(", ", b.seatIds())), BigDecimal.valueOf(b.totalPaise(), 2), id), true);
            helper.addAttachment("cinema-ticket.pdf", new ByteArrayResource(tickets.pdf(user, id)), "application/pdf");
            mail.send(message);
            status = "SENT";
        } catch (Exception ex) {
            LoggerFactory.getLogger(EmailService.class).warn("Confirmation delivery failed: {}", ex.getClass().getSimpleName());
        }
        db.update("UPDATE email_deliveries SET status=?,finished_at=now() WHERE booking_id=?", status, id);
    }
}
