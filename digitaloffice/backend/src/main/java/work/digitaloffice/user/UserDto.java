package work.digitaloffice.user;

public record UserDto(Long id, String email, String displayName, String avatarUrl) {

    public static UserDto from(User u) {
        return new UserDto(u.getId(), u.getEmail(), u.getDisplayName(), u.getAvatarUrl());
    }
}
