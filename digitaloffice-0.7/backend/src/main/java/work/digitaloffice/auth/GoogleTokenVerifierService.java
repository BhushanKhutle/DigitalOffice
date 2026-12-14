package work.digitaloffice.auth;

import com.google.api.client.googleapis.auth.oauth2.GoogleIdToken;
import com.google.api.client.googleapis.auth.oauth2.GoogleIdTokenVerifier;
import com.google.api.client.http.javanet.NetHttpTransport;
import com.google.api.client.json.gson.GsonFactory;
import java.io.IOException;
import java.security.GeneralSecurityException;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import work.digitaloffice.common.ApiException;
import work.digitaloffice.config.AppProperties;

/**
 * Verifies Google ID tokens: signature (Google public keys), issuer, audience (our client id) and expiry.
 */
@Service
public class GoogleTokenVerifierService {

    private final GoogleIdTokenVerifier verifier;

    public GoogleTokenVerifierService(AppProperties props) {
        String clientId = props.google() == null ? null : props.google().clientId();
        this.verifier = (clientId == null || clientId.isBlank())
                ? null
                : new GoogleIdTokenVerifier.Builder(new NetHttpTransport(), GsonFactory.getDefaultInstance())
                        .setAudience(List.of(clientId))
                        .build();
    }

    public boolean isConfigured() {
        return verifier != null;
    }

    public GoogleIdToken.Payload verify(String credential) {
        if (verifier == null) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Google sign-in is not configured on the server");
        }
        try {
            GoogleIdToken token = verifier.verify(credential);
            if (token == null) {
                throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid Google token");
            }
            return token.getPayload();
        } catch (GeneralSecurityException | IOException | IllegalArgumentException e) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Could not verify Google token");
        }
    }
}
