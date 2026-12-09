
from pathlib import Path
from datetime import datetime
import shutil
import sys

TARGET = Path(
    "backend/src/main/java/work/digitaloffice/config/WebConfig.java"
)

if not TARGET.exists():
    sys.exit(f"ERROR: File not found: {TARGET}")

# Backup existing configuration
backup = TARGET.with_name(
    f"WebConfig.java.bak.{datetime.now():%Y%m%d%H%M%S}"
)
shutil.copy2(TARGET, backup)

# Corrected CORS configuration
content = """package work.digitaloffice.config;

import java.util.List;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class WebConfig {

    @Bean
    public WebMvcConfigurer corsConfigurer() {
        return new WebMvcConfigurer() {

            @Override
            public void addCorsMappings(CorsRegistry registry) {
                registry.addMapping("/api/**")
                    .allowedOrigins(
                        "http://10.131.162.134:5173",
                        "http://localhost:5173"
                    )
                    .allowedMethods(
                        "GET", "POST", "PUT", "DELETE", "OPTIONS"
                    )
                    .allowedHeaders("*")
                    .allowCredentials(false)
                    .maxAge(3600);
            }
        };
    }
}
"""

TARGET.write_text(content, encoding="utf-8")

print("SUCCESS: WebConfig.java patched")
print(f"Backup: {backup}")
print("Allowed origins:")
print(" - http://10.131.162.134:5173")
print(" - http://localhost:5173")

