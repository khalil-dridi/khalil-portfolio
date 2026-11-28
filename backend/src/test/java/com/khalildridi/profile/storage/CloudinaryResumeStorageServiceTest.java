package com.khalildridi.profile.storage;

import com.cloudinary.Cloudinary;
import com.cloudinary.Uploader;
import com.khalildridi.config.CloudinaryProperties;
import com.khalildridi.profile.exception.CloudinaryNotConfiguredException;
import com.khalildridi.profile.exception.ResumeStorageException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;

import java.io.IOException;
import java.util.Map;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(OutputCaptureExtension.class)
class CloudinaryResumeStorageServiceTest {
    private Cloudinary cloudinary;
    private Uploader uploader;
    private CloudinaryProperties properties;
    private CloudinaryResumeStorageService storage;

    @BeforeEach void setUp() {
        cloudinary = mock(Cloudinary.class);
        uploader = mock(Uploader.class);
        when(cloudinary.uploader()).thenReturn(uploader);
        properties = new CloudinaryProperties();
        properties.setCloudName("cloud"); properties.setApiKey("key"); properties.setApiSecret("secret");
        storage = new CloudinaryResumeStorageService(cloudinary, properties);
    }

    @Test void uploadsAsRawWithUniquePdfIdAndReturnsCloudinaryMetadata() throws Exception {
        when(uploader.upload(any(), anyMap())).thenReturn(Map.of("secure_url", "https://res.cloudinary.com/cloud/raw/upload/cv.pdf", "public_id", "khalil-portfolio/profile/cv/cv.pdf", "resource_type", "raw"));
        StoredResume result = storage.store("%PDF-1.7".getBytes());
        assertThat(result.secureUrl()).startsWith("https://");
        assertThat(result.publicId()).isEqualTo("khalil-portfolio/profile/cv/cv.pdf");
        assertThat(result.resourceType()).isEqualTo("raw");
        ArgumentCaptor<Map> options = ArgumentCaptor.forClass(Map.class);
        verify(uploader).upload(any(), options.capture());
        assertThat(options.getValue()).containsEntry("resource_type", "raw").containsEntry("folder", "khalil-portfolio/profile/cv");
        assertThat((String) options.getValue().get("public_id")).endsWith(".pdf");
    }

    @Test void rejectsMissingCredentialsBeforeCallingCloudinary() {
        properties.setApiSecret("");
        assertThatThrownBy(() -> storage.store(new byte[]{1})).isInstanceOf(CloudinaryNotConfiguredException.class);
        verifyNoInteractions(uploader);
    }

    @Test void wrapsUploadAndInvalidResponseFailuresWithoutLeakingSecrets() throws Exception {
        when(uploader.upload(any(), anyMap())).thenThrow(new IOException("secret must not reach client"));
        assertThatThrownBy(() -> storage.store(new byte[]{1})).isInstanceOf(ResumeStorageException.class)
                .hasMessage("Cloudinary resume upload failed");
        reset(uploader);
        when(cloudinary.uploader()).thenReturn(uploader);
        when(uploader.upload(any(), anyMap())).thenReturn(Map.of("result", "ok"));
        assertThatThrownBy(() -> storage.store(new byte[]{1})).isInstanceOf(ResumeStorageException.class);
    }

    @Test void logsSanitizedProviderStatusAndMessageButReturnsGenericFailure(CapturedOutput output) throws Exception {
        when(uploader.upload(any(), anyMap())).thenThrow(new RuntimeException(
                "Server returned unexpected status code - 401 - Invalid API Key: key and api_secret=secret; Authorization: Bearer abc.def.token"));

        assertThatThrownBy(() -> storage.store("%PDF-1.7".getBytes()))
                .isInstanceOf(ResumeStorageException.class)
                .hasMessage("Cloudinary resume upload failed")
                .hasRootCauseInstanceOf(RuntimeException.class);

        assertThat(output.getAll())
                .contains("exceptionType=java.lang.RuntimeException", "httpStatus=401", "Invalid API Key")
                .doesNotContain("api_secret=secret", "key and", "secret", "abc.def.token");
    }

    @Test void reportsNetworkFailuresWithoutInventingAnHttpStatus(CapturedOutput output) throws Exception {
        when(uploader.upload(any(), anyMap())).thenThrow(new IOException("Connection timed out"));

        assertThatThrownBy(() -> storage.store("%PDF-1.7".getBytes()))
                .isInstanceOf(ResumeStorageException.class)
                .hasRootCauseInstanceOf(IOException.class);

        assertThat(output.getAll())
                .contains("exceptionType=java.io.IOException", "httpStatus=unavailable", "Connection timed out");
    }

    @Test void deletesRawAssetAndChecksCloudinaryResult() throws Exception {
        when(uploader.destroy(eq("folder/cv.pdf"), anyMap())).thenReturn(Map.of("result", "ok"));
        storage.delete("folder/cv.pdf", "raw");
        ArgumentCaptor<Map> options = ArgumentCaptor.forClass(Map.class);
        verify(uploader).destroy(eq("folder/cv.pdf"), options.capture());
        assertThat(options.getValue()).containsEntry("resource_type", "raw");
        when(uploader.destroy(anyString(), anyMap())).thenReturn(Map.of("result", "error"));
        assertThatThrownBy(() -> storage.delete("folder/cv.pdf", "raw")).isInstanceOf(ResumeStorageException.class);
    }
}
