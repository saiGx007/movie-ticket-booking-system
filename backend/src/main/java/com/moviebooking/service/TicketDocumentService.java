package com.moviebooking.service;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.WriterException;
import com.google.zxing.client.j2se.MatrixToImageWriter;
import com.google.zxing.qrcode.QRCodeWriter;
import com.moviebooking.dto.BookingResponse;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.text.NumberFormat;
import java.util.Locale;
import org.apache.pdfbox.pdmodel.*;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.*;
import org.apache.pdfbox.pdmodel.graphics.image.LosslessFactory;
import org.springframework.stereotype.Service;

@Service
public class TicketDocumentService {
    public byte[] qrPng(String ticketCode) {
        try {
            var matrix = new QRCodeWriter().encode(ticketCode, BarcodeFormat.QR_CODE, 320, 320);
            var output = new ByteArrayOutputStream();
            MatrixToImageWriter.writeToStream(matrix, "PNG", output);
            return output.toByteArray();
        } catch (WriterException | IOException ex) {
            throw new IllegalStateException("Ticket QR generation failed.", ex);
        }
    }

    public byte[] pdf(BookingResponse booking, String ticketCode, String transactionId) {
        try (var document = new PDDocument();
             var output = new ByteArrayOutputStream()) {
            var page = new PDPage(PDRectangle.LETTER);
            document.addPage(page);
            var qrImage = LosslessFactory.createFromImage(
                    document, javax.imageio.ImageIO.read(new java.io.ByteArrayInputStream(qrPng(ticketCode))));
            try (var content = new PDPageContentStream(document, page)) {
                writeLine(content, "CINEBOOK DEMO TICKET", 54, 735, 18, true);
                writeLine(content, safe(booking.title()), 54, 696, 15, true);
                writeLine(content, safe(booking.theatre()) + " · " + safe(booking.screen()), 54, 670, 11, false);
                writeLine(content, booking.startsAt().toString(), 54, 650, 11, false);
                writeLine(content, "Seats: " + String.join(", ", booking.seatIds()), 54, 622, 12, true);
                writeLine(content, "Booking: " + booking.bookingId(), 54, 598, 11, false);
                writeLine(content, "Demo transaction: " + transactionId, 54, 578, 10, false);
                writeLine(content, "Total: INR " + NumberFormat.getNumberInstance(Locale.ROOT)
                        .format(booking.totalPaise() / 100.0), 54, 558, 11, false);
                content.drawImage(qrImage, 54, 300, 220, 220);
                writeLine(content, "This ticket is valid only when confirmed by CineBook staff.", 54, 276, 9, false);
            }
            document.save(output);
            return output.toByteArray();
        } catch (IOException ex) {
            throw new IllegalStateException("Ticket PDF generation failed.", ex);
        }
    }

    private static void writeLine(PDPageContentStream content, String text, float x, float y,
                                  float size, boolean bold) throws IOException {
        content.beginText();
        content.setFont(new PDType1Font(bold
                ? Standard14Fonts.FontName.HELVETICA_BOLD
                : Standard14Fonts.FontName.HELVETICA), size);
        content.newLineAtOffset(x, y);
        content.showText(safe(text));
        content.endText();
    }

    private static String safe(String value) {
        return value.replaceAll("[^\\x20-\\x7E]", " ");
    }
}
