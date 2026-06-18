package chat_app.dto;

import java.util.List;

public record GroupCreateRequest(
        String name,
        List<Long> memberIds
) {
}
