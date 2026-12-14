package com.moviebooking.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

@Entity
@Table(name = "bookings")
public class Booking {
    @Id
    private String id = UUID.randomUUID().toString();
    @Column(name = "user_id", nullable = false)
    private String userId;
    @Column(name = "show_id", nullable = false)
    private String showId;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private BookingStatus status;
    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;
    @Column(name = "subtotal_paise", nullable = false)
    private long subtotalPaise;
    @Column(name = "fee_paise", nullable = false)
    private long feePaise;
    @Column(name = "gst_paise", nullable = false)
    private long gstPaise;
    @Column(name = "total_paise", nullable = false)
    private long totalPaise;
    @Column(name = "email_status", nullable = false)
    private String emailStatus = "PENDING";
    @Column(name = "refund_status", nullable = false)
    private String refundStatus = "NONE";
    @Column(name = "ticket_code")
    private String ticketCode;
    @Enumerated(EnumType.STRING)
    @Column(name = "payment_method")
    private PaymentMethod paymentMethod;
    @Column(name = "transaction_id")
    private String transactionId;
    @Column(name = "refund_id")
    private String refundId;
    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;
    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected Booking() {}

    public Booking(String userId, String showId, Instant expiresAt, long subtotalPaise,
                   long feePaise, long gstPaise, long totalPaise) {
        this.userId = userId;
        this.showId = showId;
        this.status = BookingStatus.HELD;
        this.expiresAt = expiresAt;
        this.subtotalPaise = subtotalPaise;
        this.feePaise = feePaise;
        this.gstPaise = gstPaise;
        this.totalPaise = totalPaise;
    }

    public String getId() { return id; }
    public String getUserId() { return userId; }
    public String getShowId() { return showId; }
    public BookingStatus getStatus() { return status; }
    public Instant getExpiresAt() { return expiresAt; }
    public long getSubtotalPaise() { return subtotalPaise; }
    public long getFeePaise() { return feePaise; }
    public long getGstPaise() { return gstPaise; }
    public long getTotalPaise() { return totalPaise; }
    public String getEmailStatus() { return emailStatus; }
    public String getRefundStatus() { return refundStatus; }
    public String getTicketCode() { return ticketCode; }
    public PaymentMethod getPaymentMethod() { return paymentMethod; }
    public String getTransactionId() { return transactionId; }
    public String getRefundId() { return refundId; }
    public Instant getCreatedAt() { return createdAt; }

    public void expire() { status = BookingStatus.EXPIRED; }
    public void confirm(PaymentMethod method, String transactionId, String ticketCode) {
        status = BookingStatus.CONFIRMED;
        paymentMethod = method;
        this.transactionId = transactionId;
        this.ticketCode = ticketCode;
    }
    public void cancel(String refundId) {
        status = BookingStatus.CANCELLED;
        refundStatus = refundId == null ? "NONE" : "REFUNDED";
        this.refundId = refundId;
    }
}
