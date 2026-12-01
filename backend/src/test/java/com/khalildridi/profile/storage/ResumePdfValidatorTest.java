package com.khalildridi.profile.storage;

import com.khalildridi.profile.exception.ResumeTooLargeException;
import com.khalildridi.profile.exception.ResumeValidationException;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

import static org.assertj.core.api.Assertions.*;

class ResumePdfValidatorTest {
    private static final byte[] PDF = "%PDF-1.7\nbody".getBytes(java.nio.charset.StandardCharsets.US_ASCII);
    private final ResumePdfValidator validator = new ResumePdfValidator(20);

    @Test void acceptsPdfAndUppercaseExtensionAndSanitizesPath() {
        var file = new MockMultipartFile("file", "C:\\unsafe\\cv.PDF", "text/plain", PDF);
        var result = validator.validate(file);
        assertThat(result.filename()).isEqualTo("cv.PDF");
        assertThat(result.bytes()).containsExactly(PDF);
    }

    @Test void rejectsMissingEmptyWrongExtensionAndWrongSignature() {
        assertThatThrownBy(() -> validator.validate(null)).isInstanceOf(ResumeValidationException.class);
        assertThatThrownBy(() -> validator.validate(new MockMultipartFile("file", "cv.pdf", "", new byte[0])))
                .isInstanceOf(ResumeValidationException.class);
        assertThatThrownBy(() -> validator.validate(new MockMultipartFile("file", "cv.doc", "application/pdf", PDF)))
                .isInstanceOf(ResumeValidationException.class);
        assertThatThrownBy(() -> validator.validate(new MockMultipartFile("file", "cv.pdf", "application/pdf", "not-pdf".getBytes())))
                .isInstanceOf(ResumeValidationException.class);
    }

    @Test void rejectsFileOverConfiguredMaximum() {
        byte[] bytes = new byte[21];
        System.arraycopy(PDF, 0, bytes, 0, 5);
        assertThatThrownBy(() -> validator.validate(new MockMultipartFile("file", "cv.pdf", "application/pdf", bytes)))
                .isInstanceOf(ResumeTooLargeException.class);
    }

    @Test void validatedResumeUsesContentEqualityDefensiveCopiesAndSafeSummary() {
        byte[] source = PDF.clone();
        var first = new ResumePdfValidator.ValidatedResume(source, "cv.pdf");
        source[0] = 'X';
        var second = new ResumePdfValidator.ValidatedResume(PDF.clone(), "cv.pdf");

        assertThat(first).isEqualTo(second);
        assertThat(first.hashCode()).isEqualTo(second.hashCode());
        assertThat(first.toString()).contains("bytesLength=").doesNotContain("%PDF-");
        byte[] exposed = first.bytes();
        exposed[0] = 'X';
        assertThat(first.bytes()).containsExactly(PDF);
        assertThat(first).isNotEqualTo(new ResumePdfValidator.ValidatedResume(PDF.clone(), "other.pdf"));
    }
}
