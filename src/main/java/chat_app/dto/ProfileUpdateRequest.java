package chat_app.dto;

public record ProfileUpdateRequest(
        String username,
        String email,
        String status,
        String avatarUrl,
        String cardUrl
) {
}
