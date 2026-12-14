package com.moviebooking.service;

import com.google.zxing.*;
import com.google.zxing.client.j2se.MatrixToImageWriter;
import com.google.zxing.qrcode.QRCodeWriter;
import com.moviebooking.dto.Checkout.Detail;
import java.io.*;
import java.math.BigDecimal;
import java.time.format.DateTimeFormatter;
import java.util.*;
import org.apache.pdfbox.pdmodel.*;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.*;
import org.apache.pdfbox.pdmodel.graphics.image.PDImageXObject;
import org.springframework.stereotype.Component;

@Component
public class TicketRenderer {
    private static final PDType1Font REGULAR = new PDType1Font(Standard14Fonts.FontName.HELVETICA);
    private static final PDType1Font BOLD = new PDType1Font(Standard14Fonts.FontName.HELVETICA_BOLD);
    static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("EEE, dd MMM yyyy  HH:mm 'IST'", Locale.ENGLISH);

    public byte[] qr(String code) {
        try (var bytes = new ByteArrayOutputStream()) {
            var matrix = new QRCodeWriter().encode(code, BarcodeFormat.QR_CODE, 480, 480);
            MatrixToImageWriter.writeToStream(matrix, "PNG", bytes);
            return bytes.toByteArray();
        } catch (IOException | WriterException ex) {
            throw new IllegalStateException("Could not render ticket", ex);
        }
    }

    public byte[] pdf(Detail b, String code) {
        try (var doc = new PDDocument(); var bytes = new ByteArrayOutputStream()) {
            var page = new PDPage(PDRectangle.A4);
            doc.addPage(page);
            var image = PDImageXObject.createFromByteArray(doc, qr(code), "Ticket QR");
            try (var c = new PDPageContentStream(doc, page)) {
                c.setNonStrokingColor(0.06f, 0.12f, 0.22f);
                c.addRect(32, 684, 531, 120);
                c.fill();
                c.setNonStrokingColor(0.43f, 0.94f, 0.77f);
                text(c, BOLD, 12, 54, 771, "MOVIE BOOKING     /     DEMO E-TICKET");
                text(c, BOLD, 11, 453, 771, "CONFIRMED");
                c.setNonStrokingColor(1f);
                text(c, BOLD, 26, 54, 718, b.title());
                c.setNonStrokingColor(0.06f, 0.12f, 0.22f);
                text(c, BOLD, 17, 54, 646, b.theatre() + "   /   " + b.screen());
                text(c, REGULAR, 15, 54, 617, DATE.format(b.startsAt()));
                text(c, BOLD, 11, 54, 568, "SEATS");
                for (int n = 0; n < b.seatIds().size(); n += 15) {
                    text(c, REGULAR, 11, 54, 544 - n / 15 * 16,
                            String.join(",  ", b.seatIds().subList(n, Math.min(n + 15, b.seatIds().size()))));
                }
                c.setStrokingColor(0.6f);
                c.setLineDashPattern(new float[]{4,4}, 0);
                c.moveTo(32, 351);
                c.lineTo(563, 351);
                c.stroke();
                c.drawImage(image, 337, 106, 216, 216);
                text(c, BOLD, 11, 54, 289, "BOOKING ID");
                text(c, REGULAR, 11, 54, 267, b.bookingId());
                text(c, BOLD, 11, 54, 223, "SIMULATED PAYMENT");
                text(c, BOLD, 20, 54, 195, "INR " + BigDecimal.valueOf(b.totalPaise(), 2));
                text(c, REGULAR, 11, 54, 123, "Present this QR code at the cinema entrance.");
                text(c, REGULAR, 10, 54, 67, "Keep this ticket private. Cancelled tickets are invalid.");
            }
            doc.save(bytes);
            return bytes.toByteArray();
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        }
    }

    private void text(PDPageContentStream c, PDType1Font font, int size, int x, int y, String value)
            throws IOException {
        c.beginText();
        c.setFont(font, size);
        c.newLineAtOffset(x, y);
        c.showText(value);
        c.endText();
    }
}
