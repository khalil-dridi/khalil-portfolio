package com.khalildridi.profile.storage;

import com.khalildridi.profile.exception.ResumeTooLargeException;
import com.khalildridi.profile.exception.ResumeValidationException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

@Component
public class ResumePdfValidator {
    private final long maxSizeBytes;

    public ResumePdfValidator(@Value("${app.profile.resume.max-size-bytes:10485760}") long maxSizeBytes) {
        if (maxSizeBytes <= 0) throw new IllegalArgumentException("Resume size limit must be positive");
        this.maxSizeBytes = maxSizeBytes;
    }

    public ValidatedResume validate(MultipartFile file) {
        if (file == null) throw new ResumeValidationException("A PDF file is required");
        if (file.isEmpty()) throw new ResumeValidationException("The PDF file must not be empty");
        if (file.getSize() > maxSizeBytes) throw new ResumeTooLargeException();
        String filename = safeFilename(file.getOriginalFilename());
        if (!filename.toLowerCase(java.util.Locale.ROOT).endsWith(".pdf")) {
            throw new ResumeValidationException("The uploaded file must have a .pdf extension");
        }
        try {
            byte[] bytes = file.getBytes();
            if (bytes.length == 0) throw new ResumeValidationException("The PDF file must not be empty");
            if (bytes.length > maxSizeBytes) throw new ResumeTooLargeException();
            if (bytes.length < 5 || !"%PDF-".equals(new String(bytes, 0, 5, StandardCharsets.US_ASCII))) {
                throw new ResumeValidationException("The uploaded file does not have a valid PDF signature");
            }
            return new ValidatedResume(bytes, filename);
        } catch (IOException e) {
            throw new ResumeValidationException("The uploaded PDF could not be read");
        }
    }

    private String safeFilename(String supplied) {
        if (supplied == null || supplied.isBlank()) return "resume.pdf";
        String basename = supplied.replace('\\', '/');
        basename = basename.substring(basename.lastIndexOf('/') + 1).replaceAll("[\\p{Cntrl}\\p{Cf}]", "").trim();
        if (basename.isBlank()) return "resume.pdf";
        if (basename.length() > 255) {
            if (basename.toLowerCase(java.util.Locale.ROOT).endsWith(".pdf")) basename = basename.substring(0, 251) + ".pdf";
            else basename = basename.substring(0, 255);
        }
        return basename;
    }

    public record ValidatedResume(byte[] bytes, String filename) {
        public ValidatedResume { bytes = bytes.clone(); }
        @Override public byte[] bytes() { return bytes.clone(); }

        @Override public boolean equals(Object other) {
            return this == other || other instanceof ValidatedResume resume
                    && java.util.Arrays.equals(bytes, resume.bytes)
                    && java.util.Objects.equals(filename, resume.filename);
        }

        @Override public int hashCode() {
            return 31 * java.util.Arrays.hashCode(bytes) + java.util.Objects.hashCode(filename);
        }

        @Override public String toString() {
            return "ValidatedResume[bytesLength=" + bytes.length + ", filename=" + filename + "]";
        }
    }
}
