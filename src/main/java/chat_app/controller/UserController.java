package chat_app.controller;

import chat_app.model.User;
import chat_app.service.UserService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/users")
public class UserController {

    @Autowired
    private UserService userService;

    @GetMapping("/create-test")
    public User createTestUser() {
        User testUser = User.builder()
                .username("test_user_" + System.currentTimeMillis())
                .email("test@example.com")
                .role("USER")
                .build();

        return userService.createUser(testUser);
    }

    @GetMapping
    public List<User> getUsers() {
        return userService.getAllUsers();
    }
}