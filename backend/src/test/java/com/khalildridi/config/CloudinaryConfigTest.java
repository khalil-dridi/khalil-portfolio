package com.khalildridi.config;

import com.cloudinary.Cloudinary;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@ExtendWith(OutputCaptureExtension.class)
class CloudinaryConfigTest {

    private final ApplicationContextRunner contextRunner = new ApplicationContextRunner()
            .withUserConfiguration(CloudinaryConfig.class);

    @Test
    void createsCloudinaryBeanUsingConfiguredPropertiesWithoutLoggingSecret(CapturedOutput output) {
        String secret = "test-cloudinary-secret-that-must-not-be-logged";

        contextRunner
                .withPropertyValues(
                        "cloudinary.cloud-name=test-cloud",
                        "cloudinary.api-key=test-api-key",
                        "cloudinary.api-secret=" + secret
                )
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(context).hasSingleBean(Cloudinary.class);
                    assertThat(context.getBean(Cloudinary.class).config.cloudName).isEqualTo("test-cloud");
                    assertThat(context.getBean(Cloudinary.class).config.apiKey).isEqualTo("test-api-key");
                    assertThat(context.getBean(Cloudinary.class).config.apiSecret).isEqualTo(secret);
                    assertThat(context.getBean(CloudinaryProperties.class).isConfigured()).isTrue();
                });

        assertThat(output.getAll()).doesNotContain(secret);
    }

    @Test
    void startsWithMissingCredentialsAndDefersConfigurationFailureUntilRequired(CapturedOutput output) {
        contextRunner
                .withPropertyValues(
                        "cloudinary.cloud-name=",
                        "cloudinary.api-key=",
                        "cloudinary.api-secret="
                )
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(context).hasSingleBean(Cloudinary.class);
                    CloudinaryProperties properties = context.getBean(CloudinaryProperties.class);
                    assertThat(properties.isConfigured()).isFalse();
                    assertThatThrownBy(properties::requireConfigured)
                            .hasMessage("Cloudinary credentials are incomplete");
                });

        assertThat(output.getAll()).doesNotContain("api-secret", "Cloudinary credentials");
    }

    @Test
    void trimsWhitespaceAroundInjectedCredentials() {
        contextRunner.withPropertyValues(
                "cloudinary.cloud-name=  test-cloud  ",
                "cloudinary.api-key=  test-key  ",
                "cloudinary.api-secret=  test-secret  "
        ).run(context -> {
            assertThat(context).hasNotFailed();
            CloudinaryProperties properties = context.getBean(CloudinaryProperties.class);
            assertThat(properties.getCloudName()).isEqualTo("test-cloud");
            assertThat(properties.getApiKey()).isEqualTo("test-key");
            assertThat(properties.getApiSecret()).isEqualTo("test-secret");
        });
    }
}
