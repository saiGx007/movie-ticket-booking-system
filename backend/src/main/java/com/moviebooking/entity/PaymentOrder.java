package com.moviebooking.entity;

import jakarta.persistence.*;
import java.util.UUID;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;
import java.time.Instant;

@Entity
@Table(name = "payment_orders")
public class PaymentOrder {
    @Id
    private String id = "order_demo_" + UUID.randomUUID();
    @Column(name = "booking_id", nullable = false)
    private String bookingId;
    @Column(name = "amount_paise", nullable = false)
    private long amountPaise;
    @Column(nullable = false)
    private String currency = "INR";
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private PaymentStatus status = PaymentStatus.PENDING;
    @Enumerated(EnumType.STRING)
    @Column(name = "payment_method")
    private PaymentMethod paymentMethod;
    @Enumerated(EnumType.STRING)
    private DemoOutcome outcome;
    @Column(name = "transaction_id")
    private String transactionId;
    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;
    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected PaymentOrder() {}

    public PaymentOrder(String bookingId, long amountPaise) {
        this.bookingId = bookingId;
        this.amountPaise = amountPaise;
    }

    public String getId() { return id; }
    public String getBookingId() { return bookingId; }
    public long getAmountPaise() { return amountPaise; }
    public String getCurrency() { return currency; }
    public PaymentStatus getStatus() { return status; }
    public PaymentMethod getPaymentMethod() { return paymentMethod; }
    public DemoOutcome getOutcome() { return outcome; }
    public String getTransactionId() { return transactionId; }

    public void finish(PaymentMethod method, DemoOutcome result, String transactionId) {
        paymentMethod = method;
        outcome = result;
        this.transactionId = transactionId;
        status = result == DemoOutcome.SUCCESS ? PaymentStatus.SUCCEEDED : PaymentStatus.FAILED;
    }
}
