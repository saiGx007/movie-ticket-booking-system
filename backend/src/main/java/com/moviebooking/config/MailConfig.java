package com.moviebooking.config;

import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.*;
import org.springframework.mail.javamail.*;

@Configuration
public class MailConfig {
    @Bean
    JavaMailSender mailSender(@Value("${SMTP_HOST:}") String host, @Value("${SMTP_PORT:587}") int port,
                              @Value("${SMTP_USERNAME:}") String username,
                              @Value("${SMTP_PASSWORD:}") String password,
                              @Value("${SMTP_FROM:}") String from) {
        var sender = new JavaMailSenderImpl();
        if (host.isBlank() || username.isBlank() || password.isBlank() || from.isBlank()) {
            LoggerFactory.getLogger(MailConfig.class).warn("SMTP is unconfigured. Confirmation delivery will fail.");
            return sender;
        }
        sender.setHost(host);
        sender.setPort(port);
        sender.setUsername(username);
        sender.setPassword(password);
        var props = sender.getJavaMailProperties();
        props.setProperty("mail.smtp.auth", "true");
        props.setProperty("mail.smtp.starttls.enable", "true");
        props.setProperty("mail.smtp.starttls.required", "true");
        props.setProperty("mail.smtp.ssl.checkserveridentity", "true");
        for (String timeout : new String[]{"connectiontimeout", "timeout", "writetimeout"}) {
            props.setProperty("mail.smtp." + timeout, "7000");
        }
        return sender;
    }
}
