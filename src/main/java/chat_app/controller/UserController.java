package chat_app.controller;

import chat_app.dto.AuthRequest;
import chat_app.dto.GroupCreateRequest;
import chat_app.dto.ProfileUpdateRequest;
import chat_app.dto.UserResponse;
import chat_app.model.ChatGroup;
import chat_app.model.ChatMessage;
import chat_app.model.User;
import chat_app.repository.ChatGroupRepository;
import chat_app.repository.UserRepository;
import chat_app.service.ChatMessageService;
import chat_app.service.CurrentUserService;
import chat_app.service.UserService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/users")
public class UserController {

    @Autowired
    private UserService userService;

    @Autowired
    private ChatMessageService chatMessageService;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ChatGroupRepository chatGroupRepository;

    @Autowired
    private CurrentUserService currentUserService;

    @GetMapping("/me")
    public UserResponse me(Authentication authentication) {
        return UserResponse.fromUser(currentUserService.require(authentication), true);
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logout(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session != null) {
            session.invalidate();
        }
        SecurityContextHolder.clearContext();
    }

    @GetMapping("/messages/{roomId}")
    public List<ChatMessage> getHistory(@PathVariable String roomId, Authentication authentication) {
        User actor = currentUserService.require(authentication);
        currentUserService.requireRoomAccess(actor, roomId);
        return chatMessageService.getMessagesByRoomId(roomId);
    }

    @GetMapping
    public List<UserResponse> getUsers(Authentication authentication) {
        User actor = currentUserService.require(authentication);
        currentUserService.requireAdmin(actor);
        return userService.getAllUsers().stream()
                .map(user -> UserResponse.fromUser(user, true))
                .collect(Collectors.toList());
    }

    @GetMapping("/directory")
    public List<UserResponse> getDirectory(Authentication authentication) {
        currentUserService.require(authentication);
        return userService.getAllUsers().stream()
                .map(user -> UserResponse.fromUser(user, false))
                .collect(Collectors.toList());
    }

    @PostMapping("/register")
    public UserResponse register(@RequestBody AuthRequest request, HttpServletRequest httpServletRequest) {
        User user = userService.register(User.builder()
                .username(request.username())
                .password(request.password())
                .email(request.email())
                .build());

        authenticateSession(user, httpServletRequest);
        return UserResponse.fromUser(user, true);
    }

    @PostMapping("/login")
    public UserResponse login(@RequestBody AuthRequest request, HttpServletRequest httpServletRequest) {
        User user = userService.login(request.username(), request.password());
        authenticateSession(user, httpServletRequest);
        return UserResponse.fromUser(user, true);
    }

    @GetMapping("/search")
    public List<UserResponse> searchUsers(@RequestParam String query, Authentication authentication) {
        User actor = currentUserService.require(authentication);
        return userRepository.findByUsernameContainingIgnoreCase(query).stream()
                .filter(u -> !u.getId().equals(actor.getId()))
                .map(user -> UserResponse.fromUser(user, false))
                .collect(Collectors.toList());
    }

    @PutMapping("/{id}")
    public UserResponse updateProfile(@PathVariable Long id,
                                      @RequestBody ProfileUpdateRequest updatedUser,
                                      Authentication authentication) {
        User actor = currentUserService.require(authentication);
        currentUserService.requireSelfOrAdmin(actor, id);

        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));

        if (updatedUser.username() != null && !updatedUser.username().isBlank()) {
            userRepository.findByUsername(updatedUser.username())
                    .filter(found -> !found.getId().equals(user.getId()))
                    .ifPresent(found -> {
                        throw new ResponseStatusException(HttpStatus.CONFLICT, "Username already exists");
                    });
            user.setUsername(updatedUser.username().trim());
        }

        if (updatedUser.email() != null) {
            String email = updatedUser.email().trim();
            if (!email.isEmpty()) {
                userRepository.findByEmail(email)
                        .filter(found -> !found.getId().equals(user.getId()))
                        .ifPresent(found -> {
                            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email already exists");
                        });
                user.setEmail(email);
            } else {
                user.setEmail(null);
            }
        }

        if (updatedUser.status() != null) {
            user.setStatus(updatedUser.status().trim());
        }
        if (updatedUser.avatarUrl() != null) {
            user.setAvatarUrl(updatedUser.avatarUrl());
        }
        if (updatedUser.cardUrl() != null) {
            user.setCardUrl(updatedUser.cardUrl());
        }

        User savedUser = userRepository.save(user);
        return UserResponse.fromUser(savedUser, true);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteUser(@PathVariable Long id) {
        userRepository.deleteById(id);
    }

    @PatchMapping("/{id}/ban")
    public UserResponse banUser(@PathVariable Long id) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
        user.setRole("BANNED");
        return UserResponse.fromUser(userRepository.save(user), true);
    }

    @PatchMapping("/{id}/role")
    public UserResponse changeRole(@PathVariable Long id, @RequestParam String role) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));

        if (!List.of("ADMIN", "USER", "BANNED").contains(role)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported role");
        }

        user.setRole(role);
        return UserResponse.fromUser(userRepository.save(user), true);
    }

    @PostMapping("/groups")
    public ChatGroup createGroup(@RequestBody GroupCreateRequest groupRequest, Authentication authentication) {
        User actor = currentUserService.require(authentication);

        if (groupRequest.name() == null || groupRequest.name().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Group name is required");
        }

        LinkedHashSet<Long> memberIds = new LinkedHashSet<>();
        memberIds.add(actor.getId());
        if (groupRequest.memberIds() != null) {
            memberIds.addAll(groupRequest.memberIds().stream()
                    .filter(id -> id != null && !id.equals(actor.getId()) && userRepository.existsById(id))
                    .collect(Collectors.toSet()));
        }

        ChatGroup group = ChatGroup.builder()
                .id("G_" + UUID.randomUUID())
                .name(groupRequest.name().trim())
                .creatorId(actor.getId())
                .memberIds(memberIds.stream().toList())
                .build();

        return chatGroupRepository.save(group);
    }

    @GetMapping("/groups/{userId}")
    public List<ChatGroup> getUserGroups(@PathVariable Long userId, Authentication authentication) {
        User actor = currentUserService.require(authentication);
        currentUserService.requireSelfOrAdmin(actor, userId);

        return chatGroupRepository.findAll().stream()
                .filter(g -> g.getMemberIds() != null && g.getMemberIds().contains(userId))
                .collect(Collectors.toList());
    }

    private void authenticateSession(User user, HttpServletRequest request) {
        UsernamePasswordAuthenticationToken authenticationToken = new UsernamePasswordAuthenticationToken(
                user.getUsername(),
                null,
                List.of(new SimpleGrantedAuthority("ROLE_" + user.getRole()))
        );

        SecurityContext securityContext = SecurityContextHolder.createEmptyContext();
        securityContext.setAuthentication(authenticationToken);
        SecurityContextHolder.setContext(securityContext);
        request.getSession(true).setAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY, securityContext);
    }
}