package chat_app.model;

import jakarta.persistence.*;
import lombok.*;
import java.util.List;

@Entity
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class ChatGroup {
    @Id
    private String id;

    private String name;
    private Long creatorId;

    @ElementCollection
    private List<Long> memberIds;
}