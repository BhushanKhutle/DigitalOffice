package work.digitaloffice.user;

/**
 * Current user as seen by the frontend. Never contains password hashes or token data.
 *
 * @param emailVerified      the user proved they own `email`
 * @param mustChangePassword signed in with a temporary password; the API allows only /api/auth/** until changed
 * @param hasPassword        can sign in with user ID + password
 * @param hasGoogle          can sign in with Google
 * @param loginId            user ID for password sign-in (null if none)
 */
public record UserDto(Long id, String email, String displayName, String avatarUrl,
                      boolean emailVerified, boolean mustChangePassword, boolean hasPassword, boolean hasGoogle,
                      String loginId) {

    public static UserDto from(User u) {
        return new UserDto(u.getId(), u.getEmail(), u.getDisplayName(), u.getAvatarUrl(),
                u.getEmailVerifiedAt() != null, false, false, false, null);
    }
}
