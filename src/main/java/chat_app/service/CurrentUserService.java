package chat_app.service;

import chat_app.model.ChatGroup;
import chat_app.model.User;
import chat_app.repository.ChatGroupRepository;
import chat_app.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.security.Principal;
import java.util.Arrays;

@Service
public class CurrentUserService {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ChatGroupRepository chatGroupRepository;

    public User require(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated() || "anonymousUser".equals(authentication.getName())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }

        return userRepository.findByUsername(authentication.getName())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
    }

    public User require(Principal principal) {
        if (principal == null || principal.getName() == null || principal.getName().isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }

        return userRepository.findByUsername(principal.getName())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
    }

    public boolean isAdmin(User user) {
        return "ADMIN".equals(user.getRole());
    }

    public void requireSelfOrAdmin(User actor, Long targetUserId) {
        if (!isAdmin(actor) && !actor.getId().equals(targetUserId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied");
        }
    }

    public void requireAdmin(User actor) {
        if (!isAdmin(actor)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Admin access required");
        }
    }

    public void requireRoomAccess(User actor, String roomId) {
        if (roomId == null || roomId.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Room id is required");
        }

        if (roomId.startsWith("G_")) {
            ChatGroup group = chatGroupRepository.findById(roomId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Group not found"));

            if (group.getMemberIds() == null || !group.getMemberIds().contains(actor.getId())) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Group access denied");
            }
            return;
        }

        String[] ids = roomId.split("_");
        if (ids.length != 2) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid direct room id");
        }

        boolean allowed;
        try {
            allowed = Arrays.stream(ids)
                    .map(Long::parseLong)
                    .anyMatch(id -> id.equals(actor.getId()));
        } catch (NumberFormatException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid direct room id");
        }

        if (!allowed) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Direct room access denied");
        }
    }

    public void requireUserTopicAccess(User actor, String destination) {
        String prefix = "/topic/user.";
        if (!destination.startsWith(prefix)) {
            return;
        }

        Long targetUserId;
        try {
            targetUserId = Long.parseLong(destination.substring(prefix.length()));
        } catch (NumberFormatException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid user topic");
        }
        if (!actor.getId().equals(targetUserId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "User topic access denied");
        }
    }
}
