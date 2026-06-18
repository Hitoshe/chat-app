package chat_app.dto;

public record AuthRequest(
        String username,
        String password,
        String email
) {
}
