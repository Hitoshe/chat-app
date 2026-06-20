package chat_app.config;

import chat_app.model.User;
import chat_app.service.CurrentUserService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessageType;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

@Component
public class WebSocketSecurityInterceptor implements ChannelInterceptor {

    @Autowired
    private CurrentUserService currentUserService;

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        SimpMessageHeaderAccessor accessor = SimpMessageHeaderAccessor.wrap(message);

        if (SimpMessageType.SUBSCRIBE.equals(accessor.getMessageType())) {
            String destination = accessor.getDestination();
            if (destination != null) {
                Authentication authentication = (Authentication) accessor.getUser();
                User user = currentUserService.require(authentication);

                if (destination.startsWith("/topic/room.")) {
                    currentUserService.requireRoomAccess(user, destination.substring("/topic/room.".length()));
                } else if (destination.startsWith("/topic/user.")) {
                    currentUserService.requireUserTopicAccess(user, destination);
                }
            }
        }

        return message;
    }
}
