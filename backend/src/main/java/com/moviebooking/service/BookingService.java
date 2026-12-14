package com.moviebooking.service;

import com.moviebooking.dto.*;
import com.moviebooking.entity.*;
import com.moviebooking.exception.DomainException;
import com.moviebooking.repository.*;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class BookingService {
    private static final Duration HOLD_DURATION = Duration.ofMinutes(5);
    private static final List<String> PAYMENT_METHODS = List.of("UPI", "CARD");

    private final BookingRepository bookings;
    private final BookingSeatRepository bookingSeats;
    private final PaymentOrderRepository paymentOrders;
    private final ShowSessionRepository shows;
    private final ShowSeatRepository showSeats;
    private final UserRepository users;
    private final TicketDocumentService tickets;
    private final Clock clock;

    public BookingService(BookingRepository bookings, BookingSeatRepository bookingSeats,
                         PaymentOrderRepository paymentOrders, ShowSessionRepository shows,
                         ShowSeatRepository showSeats, UserRepository users,
                         TicketDocumentService tickets, Clock clock) {
        this.bookings = bookings;
        this.bookingSeats = bookingSeats;
        this.paymentOrders = paymentOrders;
        this.shows = shows;
        this.showSeats = showSeats;
        this.users = users;
        this.tickets = tickets;
        this.clock = clock;
    }

    @Transactional(noRollbackFor = DomainException.class)
    public SeatMapResponse seatMap(String showId) {
        ShowSession show = findShow(showId);
        expireOverdueHolds(showId, clock.instant());
        List<SeatResponse> available = showSeats.findByShowIdOrderBySeatId(showId).stream()
                .map(seat -> new SeatResponse(
                        seat.getSeatId(), seat.getCategory(), seat.getPricePaise(), seat.getStatus().name()))
                .toList();
        return new SeatMapResponse(show.getId(), show.getMovieId(), show.getTitle(), show.getTheatre(),
                show.getScreen(), show.getCityId(), show.getStartsAt(), show.getFormat(), show.getLang(), available);
    }

    @Transactional(noRollbackFor = DomainException.class)
    public HoldResponse hold(String userId, HoldRequest request) {
        if (new HashSet<>(request.seatIds()).size() != request.seatIds().size()) {
            throw badRequest("SEAT_SELECTION_INVALID", "Seat IDs must be distinct.");
        }

        ShowSession show = findShow(request.showId());
        Instant now = clock.instant();
        expireOverdueHolds(show.getId(), now);
        if (!show.getStartsAt().isAfter(now)) {
            throw new DomainException(HttpStatus.GONE, "SHOW_UNAVAILABLE", "This show has already started.");
        }

        List<ShowSeat> selected = showSeats.lockByShowAndSeatIds(show.getId(), request.seatIds());
        if (selected.size() != request.seatIds().size()) {
            throw badRequest("SEAT_SELECTION_INVALID", "One or more seat IDs do not exist for this show.");
        }
        List<String> unavailable = selected.stream()
                .filter(seat -> seat.getStatus() != SeatStatus.AVAILABLE)
                .map(ShowSeat::getSeatId)
                .sorted(seatOrder())
                .toList();
        if (!unavailable.isEmpty()) {
            throw new DomainException(HttpStatus.CONFLICT, "SEAT_UNAVAILABLE",
                    String.join(", ", unavailable) + " is no longer available.", unavailable);
        }

        selected.sort(Comparator.comparing(ShowSeat::getSeatId, seatOrder()));
        long subtotal = selected.stream().mapToLong(ShowSeat::getPricePaise).sum();
        long fee = roundToWholeRupees(subtotal * 0.06);
        long gst = roundToWholeRupees(fee * 0.18);
        long total = subtotal + fee + gst;
        Instant expiresAt = now.plus(HOLD_DURATION);
        Booking booking = bookings.save(new Booking(userId, show.getId(), expiresAt, subtotal, fee, gst, total));
        bookingSeats.saveAll(selected.stream()
                .map(seat -> new BookingSeat(booking.getId(), seat.getSeatId(), seat.getCategory(), seat.getPricePaise()))
                .toList());
        selected.forEach(seat -> seat.assign(booking.getId()));
        showSeats.saveAll(selected);

        return new HoldResponse(booking.getId(), show.getId(),
                selected.stream().map(ShowSeat::getSeatId).toList(), BookingStatus.HELD.name(),
                expiresAt, subtotal, fee, gst, total);
    }

    @Transactional(noRollbackFor = DomainException.class)
    public PaymentOrderCreation createPaymentOrder(String userId, OrderRequest request) {
        Booking booking = findAndLockBooking(request.bookingId());
        requireOwner(booking, userId);
        if (booking.getStatus() == BookingStatus.HELD && !booking.getExpiresAt().isAfter(clock.instant())) {
            expireBooking(booking.getId(), clock.instant());
            throw holdExpired();
        }
        if (booking.getStatus() == BookingStatus.EXPIRED) {
            throw holdExpired();
        }

        List<PaymentOrder> existing = paymentOrders.findByBookingIdOrderByCreatedAtDesc(booking.getId());
        if (booking.getStatus() == BookingStatus.CONFIRMED && !existing.isEmpty()) {
            return new PaymentOrderCreation(paymentOrderResponse(existing.get(0)), false);
        }
        if (booking.getStatus() != BookingStatus.HELD) {
            throw new DomainException(HttpStatus.CONFLICT, "BOOKING_NOT_PAYABLE",
                    "This booking cannot accept a simulated payment.");
        }
        if (!existing.isEmpty() && existing.get(0).getStatus() == PaymentStatus.PENDING) {
            return new PaymentOrderCreation(paymentOrderResponse(existing.get(0)), false);
        }

        PaymentOrder order = paymentOrders.save(new PaymentOrder(booking.getId(), booking.getTotalPaise()));
        return new PaymentOrderCreation(paymentOrderResponse(order), true);
    }

    @Transactional(noRollbackFor = DomainException.class)
    public PaymentResultResponse simulatePayment(String userId, SimulatedPaymentRequest request) {
        Booking booking = findAndLockBooking(request.bookingId());
        requireOwner(booking, userId);
        PaymentOrder order = paymentOrders.lockByIdAndBookingId(request.orderId(), booking.getId())
                .orElseThrow(() -> notFound("PAYMENT_ORDER_NOT_FOUND", "Payment order not found."));

        if (order.getStatus() != PaymentStatus.PENDING) {
            return paymentResult(booking, order);
        }
        if (booking.getStatus() == BookingStatus.EXPIRED) {
            throw holdExpired();
        }
        if (booking.getStatus() != BookingStatus.HELD) {
            throw new DomainException(HttpStatus.CONFLICT, "BOOKING_NOT_PAYABLE",
                    "This booking cannot accept a simulated payment.");
        }
        if (!booking.getExpiresAt().isAfter(clock.instant())) {
            expireBooking(booking.getId(), clock.instant());
            throw holdExpired();
        }
        if (order.getAmountPaise() != booking.getTotalPaise()) {
            throw new IllegalStateException("The stored payment amount does not match the booking total.");
        }

        String transactionId = "txn_demo_" + UUID.randomUUID();
        order.finish(request.paymentMethod(), request.outcome(), transactionId);
        if (request.outcome() == DemoOutcome.SUCCESS) {
            String ticketCode = "ticket_" + UUID.randomUUID();
            booking.confirm(request.paymentMethod(), transactionId, ticketCode);
            List<ShowSeat> heldSeats = showSeats.findByCurrentBookingIdOrderBySeatId(booking.getId());
            if (heldSeats.isEmpty() || heldSeats.stream().anyMatch(seat -> seat.getStatus() != SeatStatus.HELD)) {
                throw new IllegalStateException("The held seats do not match the booking.");
            }
            heldSeats.forEach(seat -> seat.book(booking.getId()));
            showSeats.saveAll(heldSeats);
        }
        return paymentResult(booking, order);
    }

    @Transactional(noRollbackFor = DomainException.class)
    public List<BookingSummaryResponse> myBookings(String userId) {
        Instant now = clock.instant();
        List<Booking> results = bookings.findByUserIdOrderByCreatedAtDesc(userId);
        results.stream().filter(booking -> booking.getStatus() == BookingStatus.HELD
                        && !booking.getExpiresAt().isAfter(now))
                .forEach(booking -> expireBooking(booking.getId(), now));
        return results.stream().map(booking -> summary(booking, findShow(booking.getShowId()))).toList();
    }

    @Transactional(noRollbackFor = DomainException.class)
    public BookingResponse booking(String userId, String bookingId) {
        Booking booking = findOwnedBooking(userId, bookingId);
        if (booking.getStatus() == BookingStatus.HELD && !booking.getExpiresAt().isAfter(clock.instant())) {
            expireBooking(booking.getId(), clock.instant());
        }
        return bookingResponse(booking, findShow(booking.getShowId()));
    }

    @Transactional(noRollbackFor = DomainException.class)
    public CancellationResponse cancel(String userId, String bookingId) {
        Booking booking = findAndLockBooking(bookingId);
        requireOwner(booking, userId);
        if (booking.getStatus() == BookingStatus.CANCELLED) {
            return new CancellationResponse(booking.getId(), booking.getStatus().name(),
                    booking.getRefundStatus(), booking.getRefundId());
        }
        if (booking.getStatus() != BookingStatus.CONFIRMED) {
            throw new DomainException(HttpStatus.CONFLICT, "BOOKING_NOT_CANCELLABLE",
                    "Only confirmed bookings can be cancelled.");
        }
        ShowSession show = findShow(booking.getShowId());
        if (!show.getStartsAt().isAfter(clock.instant())) {
            throw new DomainException(HttpStatus.CONFLICT, "CANCELLATION_CLOSED",
                    "This booking can no longer be cancelled.");
        }

        String refundId = booking.getTransactionId() == null
                ? null
                : "refund_demo_" + UUID.randomUUID();
        booking.cancel(refundId);
        List<ShowSeat> heldSeats = showSeats.findByCurrentBookingIdOrderBySeatId(booking.getId());
        heldSeats.forEach(seat -> seat.release(booking.getId()));
        showSeats.saveAll(heldSeats);
        return new CancellationResponse(booking.getId(), booking.getStatus().name(),
                booking.getRefundStatus(), booking.getRefundId());
    }

    @Transactional(readOnly = true)
    public byte[] ticketQr(String userId, String bookingId) {
        Booking booking = findOwnedBooking(userId, bookingId);
        requireConfirmedTicket(booking);
        return tickets.qrPng(booking.getTicketCode());
    }

    @Transactional(readOnly = true)
    public byte[] ticketPdf(String userId, String bookingId) {
        Booking booking = findOwnedBooking(userId, bookingId);
        requireConfirmedTicket(booking);
        return tickets.pdf(bookingResponse(booking, findShow(booking.getShowId())),
                booking.getTicketCode(), booking.getTransactionId());
    }

    @Transactional(readOnly = true)
    public TicketValidationResponse validateTicket(String userId, String ticketCode) {
        boolean staff = users.findById(userId).map(user -> "STAFF".equals(user.getRole())).orElse(false);
        if (!staff) {
            throw new DomainException(HttpStatus.FORBIDDEN, "FORBIDDEN", "Staff access is required.");
        }
        Booking booking = bookings.findByTicketCode(ticketCode)
                .orElseThrow(() -> notFound("TICKET_NOT_FOUND", "Ticket code was not found."));
        if (booking.getStatus() != BookingStatus.CONFIRMED) {
            throw new DomainException(HttpStatus.CONFLICT, "TICKET_INVALID",
                    "This ticket is invalid or has been cancelled.");
        }
        return new TicketValidationResponse(true, booking.getId(), booking.getShowId(),
                bookingSeats.findSeatIds(booking.getId()));
    }

    private void expireOverdueHolds(String showId, Instant now) {
        bookings.findExpired(showId, BookingStatus.HELD, now)
                .forEach(booking -> expireBooking(booking.getId(), now));
    }

    private void expireBooking(String bookingId, Instant now) {
        Booking booking = bookings.lockById(bookingId).orElse(null);
        if (booking == null || booking.getStatus() != BookingStatus.HELD
                || booking.getExpiresAt().isAfter(now)) {
            return;
        }
        booking.expire();
        List<ShowSeat> heldSeats = showSeats.findByCurrentBookingIdOrderBySeatId(booking.getId());
        heldSeats.forEach(seat -> seat.release(booking.getId()));
        showSeats.saveAll(heldSeats);
    }

    private PaymentOrderResponse paymentOrderResponse(PaymentOrder order) {
        return new PaymentOrderResponse(order.getBookingId(), order.getId(), order.getAmountPaise(),
                order.getCurrency(), true, PAYMENT_METHODS);
    }

    private PaymentResultResponse paymentResult(Booking booking, PaymentOrder order) {
        String status = order.getStatus() == PaymentStatus.SUCCEEDED ? "CONFIRMED" : "FAILED";
        String message = order.getStatus() == PaymentStatus.SUCCEEDED
                ? "Demo payment successful."
                : "Demo payment failed. Start a new attempt to retry.";
        return new PaymentResultResponse(booking.getId(), order.getId(), status,
                order.getTransactionId(), order.getPaymentMethod().name(), order.getAmountPaise(), message);
    }

    private BookingSummaryResponse summary(Booking booking, ShowSession show) {
        return new BookingSummaryResponse(booking.getId(), show.getId(), show.getTitle(), show.getStartsAt(),
                bookingSeats.findSeatIds(booking.getId()), booking.getStatus().name(), booking.getTotalPaise());
    }

    private BookingResponse bookingResponse(Booking booking, ShowSession show) {
        return new BookingResponse(booking.getId(), show.getId(), show.getTitle(), show.getTheatre(),
                show.getScreen(), show.getStartsAt(), bookingSeats.findSeatIds(booking.getId()),
                booking.getStatus().name(), booking.getTotalPaise(), booking.getEmailStatus(),
                booking.getRefundStatus(), booking.getTransactionId(),
                booking.getPaymentMethod() == null ? null : booking.getPaymentMethod().name());
    }

    private Booking findOwnedBooking(String userId, String bookingId) {
        Booking booking = bookings.findById(bookingId)
                .orElseThrow(() -> notFound("BOOKING_NOT_FOUND", "Booking not found."));
        requireOwner(booking, userId);
        return booking;
    }

    private Booking findAndLockBooking(String bookingId) {
        return bookings.lockById(bookingId)
                .orElseThrow(() -> notFound("BOOKING_NOT_FOUND", "Booking not found."));
    }

    private void requireOwner(Booking booking, String userId) {
        if (!booking.getUserId().equals(userId)) {
            throw new DomainException(HttpStatus.FORBIDDEN, "FORBIDDEN", "This booking belongs to another account.");
        }
    }

    private void requireConfirmedTicket(Booking booking) {
        if (booking.getStatus() != BookingStatus.CONFIRMED || booking.getTicketCode() == null) {
            throw new DomainException(HttpStatus.CONFLICT, "TICKET_INVALID",
                    "A confirmed booking is required to access this ticket.");
        }
    }

    private ShowSession findShow(String showId) {
        return shows.findById(showId)
                .orElseThrow(() -> notFound("SHOW_NOT_FOUND", "Show not found."));
    }

    private static long roundToWholeRupees(double paise) {
        return Math.round(paise / 100.0) * 100L;
    }

    private static Comparator<String> seatOrder() {
        return Comparator.comparing((String seatId) -> seatId.substring(0, 1))
                .thenComparingInt(seatId -> Integer.parseInt(seatId.substring(1)));
    }

    private static DomainException badRequest(String code, String message) {
        return new DomainException(HttpStatus.BAD_REQUEST, code, message);
    }

    private static DomainException notFound(String code, String message) {
        return new DomainException(HttpStatus.NOT_FOUND, code, message);
    }

    private static DomainException holdExpired() {
        return new DomainException(HttpStatus.GONE, "HOLD_EXPIRED", "The five-minute seat hold has expired.");
    }
}
