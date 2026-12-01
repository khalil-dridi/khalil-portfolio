package com.khalildridi.profile.storage;

import com.khalildridi.profile.exception.ResumeTooLargeException;
import com.khalildridi.profile.exception.ResumeValidationException;
import org.junit.jupiter.api.Test;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.mock.web.MockMultipartFile;

import java.io.IOException;

import static org.assertj.core.api.Assertions.*;

class ResumePdfValidatorTest {
    private static final byte[] PDF = "%PDF-1.7\nbody".getBytes(java.nio.charset.StandardCharsets.US_ASCII);
    private final ResumePdfValidator validator = new ResumePdfValidator(20);

    @Test void rejectsNonPositiveResumeSizeLimit() {
        assertThatThrownBy(() -> new ResumePdfValidator(0)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new ResumePdfValidator(-1)).isInstanceOf(IllegalArgumentException.class);
    }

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

    @Test void normalizesMissingControlOnlyAndOverlongFilenames() {
        assertThat(validateWithFilename(null).filename()).isEqualTo("resume.pdf");
        assertThat(validateWithFilename("  ").filename()).isEqualTo("resume.pdf");
        assertThat(validateWithFilename("/folder/\u0000\u0001").filename()).isEqualTo("resume.pdf");

        String longPdfName = "a".repeat(300) + ".pdf";
        String normalizedPdfName = validateWithFilename(longPdfName).filename();
        assertThat(normalizedPdfName).hasSize(255).endsWith(".pdf");

        String longOtherName = "b".repeat(300) + ".txt";
        assertThatThrownBy(() -> validateWithFilename(longOtherName)).isInstanceOf(ResumeValidationException.class);
    }

    @Test void checksActualReadBytesAndMapsReadFailures() throws Exception {
        MultipartFile emptyRead = org.mockito.Mockito.mock(MultipartFile.class);
        org.mockito.Mockito.when(emptyRead.isEmpty()).thenReturn(false);
        org.mockito.Mockito.when(emptyRead.getSize()).thenReturn(1L);
        org.mockito.Mockito.when(emptyRead.getOriginalFilename()).thenReturn("cv.pdf");
        org.mockito.Mockito.when(emptyRead.getBytes()).thenReturn(new byte[0]);
        assertThatThrownBy(() -> validator.validate(emptyRead)).isInstanceOf(ResumeValidationException.class);

        MultipartFile oversizedRead = org.mockito.Mockito.mock(MultipartFile.class);
        org.mockito.Mockito.when(oversizedRead.isEmpty()).thenReturn(false);
        org.mockito.Mockito.when(oversizedRead.getSize()).thenReturn(1L);
        org.mockito.Mockito.when(oversizedRead.getOriginalFilename()).thenReturn("cv.pdf");
        org.mockito.Mockito.when(oversizedRead.getBytes()).thenReturn(new byte[21]);
        assertThatThrownBy(() -> validator.validate(oversizedRead)).isInstanceOf(ResumeTooLargeException.class);

        MultipartFile unreadable = org.mockito.Mockito.mock(MultipartFile.class);
        org.mockito.Mockito.when(unreadable.isEmpty()).thenReturn(false);
        org.mockito.Mockito.when(unreadable.getSize()).thenReturn(1L);
        org.mockito.Mockito.when(unreadable.getOriginalFilename()).thenReturn("cv.pdf");
        org.mockito.Mockito.when(unreadable.getBytes()).thenThrow(new IOException("read failed"));
        assertThatThrownBy(() -> validator.validate(unreadable)).isInstanceOf(ResumeValidationException.class);
    }

    private ResumePdfValidator.ValidatedResume validateWithFilename(String filename) {
        return validator.validate(new MockMultipartFile("file", filename, "application/pdf", PDF));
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
