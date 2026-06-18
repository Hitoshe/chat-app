package chat_app.dto;

import chat_app.model.User;

public record UserResponse(
        Long id,
        String username,
        String email,
        String avatarUrl,
        String cardUrl,
        String role,
        String status
) {
    public static UserResponse fromUser(User user, boolean includeEmail) {
        return new UserResponse(
                user.getId(),
                user.getUsername(),
                includeEmail ? user.getEmail() : null,
                user.getAvatarUrl(),
                user.getCardUrl(),
                user.getRole(),
                user.getStatus()
        );
    }
}
