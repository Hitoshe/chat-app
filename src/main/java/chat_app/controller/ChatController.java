package chat_app.controller;

import chat_app.model.ChatGroup;
import chat_app.model.ChatMessage;
import chat_app.model.User;
import chat_app.repository.ChatGroupRepository;
import chat_app.repository.UserRepository;
import chat_app.service.ChatMessageService;
import chat_app.service.CurrentUserService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Controller;
import org.springframework.web.server.ResponseStatusException;

import java.security.Principal;

@Controller
public class ChatController {

    @Autowired
    private ChatMessageService chatMessageService;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ChatGroupRepository chatGroupRepository;

    @Autowired
    private SimpMessagingTemplate messagingTemplate;

    @Autowired
    private CurrentUserService currentUserService;

    @MessageMapping("/chat.sendMessage")
    public void sendMessage(@Payload ChatMessage chatMessage, Principal principal) {
        User sender = currentUserService.require(principal);
        if ("BANNED".equals(sender.getRole())) {
            return;
        }

        String roomId = chatMessage.getRoomId();
        currentUserService.requireRoomAccess(sender, roomId);

        chatMessage.setSenderId(sender.getId());
        chatMessage.setSenderName(sender.getUsername());

        if (roomId != null && roomId.startsWith("G_")) {
            ChatGroup group = chatGroupRepository.findById(roomId).orElseThrow();
            if (group.getMemberIds() == null || !group.getMemberIds().contains(sender.getId())) {
                return;
            }
            chatMessage.setReceiverId(null);
        } else {
            Long receiverId = chatMessage.getReceiverId();
            if (receiverId == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Receiver is required");
            }
            if (receiverId.equals(sender.getId())) {
                return;
            }
            userRepository.findById(receiverId).orElseThrow();

            String expectedRoomId = sender.getId() < receiverId
                    ? sender.getId() + "_" + receiverId
                    : receiverId + "_" + sender.getId();
            if (!expectedRoomId.equals(roomId)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Room mismatch");
            }
        }

        ChatMessage saved = chatMessageService.saveMessage(chatMessage);
        messagingTemplate.convertAndSend("/topic/room." + chatMessage.getRoomId(), saved);

        if (chatMessage.getReceiverId() != null) {
            messagingTemplate.convertAndSend("/topic/user." + chatMessage.getReceiverId(), saved);
        }
    }
}