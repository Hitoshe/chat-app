package chat_app.model;

import lombok.*;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.LocalDateTime;
import java.util.List;

@Document(collection = "messages")
@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
@Builder
public class ChatMessage {

    @Id
    private String id;

    private Long senderId;
    private String roomId;
    private String text;

    private List<String> mediaUrls;

    private LocalDateTime timestamp;

    private Long receiverId;
    private String senderName;
}
