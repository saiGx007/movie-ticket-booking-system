package com.moviebooking.repository;

import com.moviebooking.entity.Payment;
import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class PaymentRepository {
    private final JdbcTemplate db;

    public PaymentRepository(JdbcTemplate db) {
        this.db = db;
    }

    public Optional<Payment> find(String id) {
        return db.query("SELECT * FROM payments WHERE booking_id=?", (r,i) -> new Payment(id,
                r.getString("order_id"), r.getString("key_id"), r.getLong("amount_paise"),
                r.getString("payment_id")), id).stream().findFirst();
    }

    public void insert(Payment p) {
        db.update("INSERT INTO payments(booking_id,order_id,key_id,amount_paise) VALUES(?,?,?,?)",
                p.bookingId(), p.orderId(), p.keyId(), p.amount());
    }

    public void capture(String id, String payment) {
        db.update("UPDATE payments SET payment_id=?, captured_at=clock_timestamp() WHERE booking_id=?", payment, id);
    }
}
