package com.moviebooking;

import com.moviebooking.entity.User;
import com.moviebooking.exception.AuthException;
import com.moviebooking.repository.UserRepository;
import com.moviebooking.security.TokenService;
import com.moviebooking.service.AuthService;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;
import static org.mockito.Mockito.*;
import static org.assertj.core.api.Assertions.*;

class AuthServiceTest {
    private final UserRepository users = mock(UserRepository.class);
    private final AuthService service = new AuthService(users, mock(PasswordEncoder.class), mock(TokenService.class));

    @Test
    void profileUsesTokenSubject() {
        User user = new User("Sharan", "sharan@example.com", "test-hash");
        when(users.findById(user.getId())).thenReturn(Optional.of(user));
        assertThat(service.profile(user.getId()).email()).isEqualTo(user.getEmail());
    }

    @Test
    void deletedUserCannotReadProfile() {
        assertThatThrownBy(() -> service.profile("missing")).isInstanceOf(AuthException.class);
    }
}
