package com.khalildridi.profile.storage;

import com.khalildridi.config.CloudinaryProperties;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Builds a bounded diagnostic suitable for server logs without disclosing credentials. */
final class CloudinaryFailureDiagnostics {
    private static final Pattern STATUS = Pattern.compile("(?i)(?:status code\\s*-\\s*|http_code\\D+)(\\d{3})");
    private static final Pattern AUTH_VALUE = Pattern.compile("(?i)(api[_ -]?(?:key|secret)|authorization)\\s*[:=]\\s*[^\\s,;]+");
    private static final Pattern BEARER_TOKEN = Pattern.compile("(?i)\\bBearer\\s+[A-Za-z0-9._~+/-]+=*");
    private static final Pattern CLOUDINARY_URL = Pattern.compile("(?i)cloudinary://[^\\s\\\"']+");
    private static final int MAX_MESSAGE_LENGTH = 600;

    private CloudinaryFailureDiagnostics() { }

    static String describe(Throwable failure, CloudinaryProperties properties) {
        StringBuilder details = new StringBuilder();
        for (Throwable current = failure; current != null; current = current.getCause()) {
            if (details.length() > 0) details.append(" | ");
            details.append(current.getClass().getSimpleName()).append(": ");
            String message = current.getMessage();
            details.append(message == null || message.isBlank() ? "No provider message" : redact(message, properties));
        }
        String message = details.toString();
        if (message.length() > MAX_MESSAGE_LENGTH) message = message.substring(0, MAX_MESSAGE_LENGTH) + "…";
        return message.replaceAll("[\\p{Cntrl}&&[^\\t]]", " ");
    }

    static String httpStatus(Throwable failure) {
        for (Throwable current = failure; current != null; current = current.getCause()) {
            String message = current.getMessage();
            if (message == null) continue;
            Matcher matcher = STATUS.matcher(message);
            if (matcher.find()) return matcher.group(1);
        }
        return "unavailable";
    }

    private static String redact(String value, CloudinaryProperties properties) {
        String safe = value;
        safe = replaceSecret(safe, properties.getApiSecret());
        safe = replaceSecret(safe, properties.getApiKey());
        safe = CLOUDINARY_URL.matcher(safe).replaceAll("cloudinary://[REDACTED]");
        safe = BEARER_TOKEN.matcher(safe).replaceAll("Bearer [REDACTED]");
        return AUTH_VALUE.matcher(safe).replaceAll("$1=[REDACTED]");
    }

    private static String replaceSecret(String value, String secret) {
        if (secret == null || secret.isBlank()) return value;
        return value.replace(secret, "[REDACTED]");
    }
}
