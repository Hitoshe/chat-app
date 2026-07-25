# 🕊️ Pigeon Protocol: High-Performance Real-Time Messenger

Pigeon Protocol is a robust, full-stack messaging application designed for instant communication. It combines a sleek, gaming-inspired interface with a powerful distributed architecture capable of handling high loads.

![Java](https://img.shields.io/badge/Java-21-orange?style=for-the-badge&logo=java)
![Spring Boot](https://img.shields.io/badge/Spring_Boot-3.3-green?style=for-the-badge&logo=springboot)
![Docker](https://img.shields.io/badge/Docker-Containerized-blue?style=for-the-badge&logo=docker)
![License](https://img.shields.io/badge/License-MIT-yellow?style=for-the-badge&logo=mit)

## 🎮 Key Features

- **Real-Time Communication:** Full-duplex messaging using WebSocket (STOMP protocol).
- **Polyglot Persistence:** 
  - **PostgreSQL:** Relational data for users, roles, and squad (group) metadata.
  - **MongoDB:** Scalable document storage for massive message history.
- **S3 Media Storage:** Integrated with MinIO (S3 API) for high-speed avatar and image uploads.
- **Valorant-Inspired UI:** A custom-built Single Page Application (SPA) featuring neon aesthetics, dynamic animations, and an immersive player-card system.
- **Security:** Robust authentication powered by Spring Security and BCrypt password encoding.
- **Admin Dashboard:** Centralized control panel for user management and role assignment.

## 🛠️ Tech Stack

### Backend
- **Framework:** Spring Boot 3.3
- **Language:** Java 21 (utilizing Virtual Threads for scalability)
- **Security:** Spring Security
- **Real-time:** Spring WebSocket + STOMP
- **Storage API:** AWS SDK for Java (S3)

### Frontend
- **Architecture:** SPA (Single Page Application)
- **Styling:** Modern CSS (Flexbox/Grid, Clip-path animations)
- **Client Logic:** Vanilla JavaScript, Stomp.js, SockJS

### Infrastructure
- **Containerization:** Docker, Docker Compose
- **Databases:** PostgreSQL 15, MongoDB (Latest)
- **Object Storage:** MinIO

## 🚀 Getting Started

### Prerequisites
- Docker & Docker Compose
- JDK 17+ (to run locally without Docker)

### Installation

1. **Clone the repository:**
   ```bash
   git clone https://github.com/your-username/chat-app.git
   cd chat-app
   ```
Launch Infrastructure:
code

```Bash
docker compose up -d
```

This will start PostgreSQL, MongoDB, and MinIO.

Configure Storage:
Access MinIO console at http://localhost:9001 (admin/password) and create a bucket named pigeon-messages with Public access policy.

Run Application:

```Bash
./mvnw spring-boot:run
```

Access the App:
Open http://localhost:8080 in your browser.

🏛️ Architecture Overview
The project follows a clean, layered architecture:
Controller Layer: REST endpoints and WebSocket message mapping.
Service Layer: Core business logic (Auth, S3 integration, Message processing).
Repository Layer: Abstracted data access using Spring Data JPA and Spring Data MongoDB.
Model Layer: Encapsulated entities and document structures.

📝 License
This project is licensed under the MIT License.
Developed during professional internship at SENLA.

---
Developed with ❤️ by [Vadzim (Hitoshe)](https://github.com/Hitoshe)
