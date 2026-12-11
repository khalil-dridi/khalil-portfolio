<div align="center">

# Professional Profile Management Platform

### A Full-Stack Web Application | Java & Angular | DevOps & Cloud

A full-stack application designed to publish and manage professional profile content through a modern public interface and a secure administration dashboard.

<br>

![CI](https://github.com/khalil-dridi/profile-management-platform/actions/workflows/ci.yml/badge.svg?branch=main)
![CD](https://github.com/khalil-dridi/profile-management-platform/actions/workflows/cd.yml/badge.svg?branch=main)
![Java](https://img.shields.io/badge/Java-21-orange?logo=openjdk)
![Spring Boot](https://img.shields.io/badge/Spring%20Boot-4.1.2-6DB33F?logo=springboot)
![Angular](https://img.shields.io/badge/Angular-20-DD0031?logo=angular)
![MySQL](https://img.shields.io/badge/MySQL-8.0-4479A1?logo=mysql)
![Docker](https://img.shields.io/badge/Docker-Containerized-2496ED?logo=docker)
![Azure](https://img.shields.io/badge/Cloud-Azure-0078D4?logo=microsoftazure)

<br>

[Overview](#overview) ·
[Features](#key-features) ·
[Architecture](#architecture) ·
[Technology Stack](#technology-stack) ·
[Screenshots](#screenshots) ·
[CI/CD](#cicd-pipeline) ·
[Installation](#local-installation) ·
[Author](#author)

</div>

---

## Overview

The Professional Profile Management Platform is an individually developed full-stack web application that centralizes the management and publication of professional information.

The application provides two complementary interfaces:

- **Public Interface:** A responsive web experience for presenting professional information, career history, technical skills and completed projects.
- **Administration Dashboard:** A protected back-office that allows the administrator to manage and update the content displayed on the public interface.

Beyond the user interface, the project focuses on the complete software development lifecycle, including backend architecture, authentication, database management, containerization, automated testing, code quality and cloud deployment.

---

## Key Features

### Public Interface

- Professional homepage and personal introduction.
- Profile and background presentation.
- Career information and professional experience.
- Education and technical skills presentation.
- Interactive project gallery.
- Individual project detail pages.
- Contact interface.
- Responsive and interactive user experience.

### Administration Dashboard

- Secure administrator authentication.
- Centralized profile information management.
- Project creation, editing and management.
- Career information management.
- Experience, education and skills management.
- Profile image and project media management.
- Dynamic content updates without modifying the frontend source code.

### Security

- Spring Security integration.
- JWT-based authentication.
- Short-lived access tokens.
- Refresh-token rotation and revocation.
- Secure, HTTP-only refresh-token cookies.
- BCrypt password hashing.
- CSRF protection.
- Role-based authorization for administrative endpoints.
- Configurable CORS policies.

---

## Screenshots

### 1. Public Interface

The public interface presents professional information through a modern and responsive design.

<div align="center">

#### Home

<img src="docs/images/Visitor_Home.png" width="95%" alt="Public homepage">

<br><br>

</div>

<table>
<tr>
<td width="50%" align="center">

**About**

<img src="docs/images/Visitor_Apropos.png" width="100%" alt="About page">

</td>
<td width="50%" align="center">

**Technical Skills**

<img src="docs/images/Visitor_Compentences.png" width="100%" alt="Technical skills page">

</td>
</tr>
<tr>
<td width="50%" align="center">

**Projects**

<img src="docs/images/Visitor_projects.png" width="100%" alt="Public projects page">

</td>
<td width="50%" align="center">

**Contact**

<img src="docs/images/Visitor_contact.png" width="100%" alt="Contact page">

</td>
</tr>
</table>

---

### 2. Administration Dashboard

The administration interface provides centralized content management and protected access to administrative features.

<div align="center">

#### Administrator Authentication

<img src="docs/images/Login.png" width="75%" alt="Administrator login">

</div>

<table>
<tr>
<td width="50%" align="center">

**Profile Management**

<img src="docs/images/Admin_profilemanagement.png" width="100%" alt="Profile management dashboard">

</td>
<td width="50%" align="center">

**Project Management**

<img src="docs/images/Admin_projects.png" width="100%" alt="Project management dashboard">

</td>
</tr>
<tr>
<td width="50%" align="center">

**Skills Management**

<img src="docs/images/Admin_competence.png" width="100%" alt="Skills management dashboard">

</td>
<td width="50%" align="center">

**Additional Application View**

<img src="docs/images/Screenshot%20from%202026-12-11%2023-36-43.png" width="100%" alt="Additional application screenshot">

</td>
</tr>
</table>

---

### 3. DevOps, CI/CD & Code Quality

Automated workflows manage testing, code quality analysis, Docker image publication and cloud deployment.

<table>
<tr>
<td width="50%" align="center">

**Backend CI – GitHub Actions**

<img src="docs/images/BackendCiGithubActions.png" width="100%" alt="Backend continuous integration">

</td>
<td width="50%" align="center">

**Continuous Deployment**

<img src="docs/images/CdGithubActions.png" width="100%" alt="Continuous deployment pipeline">

</td>
</tr>
</table>

<div align="center">

**SonarCloud – Quality Gate & Code Coverage**

<img src="docs/images/SonarCloudQualyPassedCouverage89.png" width="90%" alt="SonarCloud quality analysis">

<sub>Recorded SonarCloud analysis showing a passed Quality Gate and 89% code coverage.</sub>

</div>

---

## Architecture

The application follows a separated frontend/backend architecture.

### High-Level Architecture

```mermaid
flowchart TB

    USER["User / Browser"]

    subgraph FRONTEND["Frontend Layer"]
        ANGULAR["Angular 20 SPA"]
        NGINX["Nginx Web Server"]
    end

    subgraph BACKEND["Backend Layer"]
        API["Spring Boot REST API"]
        SECURITY["Spring Security / JWT"]
        SERVICES["Business Services"]
    end

    DATABASE[("MySQL 8")]
    CLOUDINARY["Cloudinary Media Storage"]

    USER --> NGINX
    NGINX --> ANGULAR
    ANGULAR --> NGINX
    NGINX -->|"Reverse Proxy /api"| API

    API --> SECURITY
    SECURITY --> SERVICES

    SERVICES --> DATABASE
    SERVICES --> CLOUDINARY
```

### Main Components

| Component | Responsibility |
|---|---|
| Angular | Public interface and administration dashboard |
| Nginx | Frontend delivery and API reverse proxy |
| Spring Boot | REST API and business logic |
| Spring Security | Authentication and authorization |
| JWT | Stateless access-token authentication |
| Spring Data JPA | Database persistence |
| Flyway | Database schema migrations |
| MySQL | Relational data storage |
| Cloudinary | Media storage and management |
| Docker | Application containerization |
| Azure Container Apps | Cloud application hosting |

### Backend Organization

The backend is organized into domain-oriented packages:

```text
backend/
└── src/
    └── main/
        ├── java/com/khalildridi/
        │   ├── auth/
        │   │   ├── config/
        │   │   ├── controller/
        │   │   ├── dto/
        │   │   ├── entity/
        │   │   ├── repository/
        │   │   └── service/
        │   │
        │   ├── profile/
        │   │   ├── controller/
        │   │   ├── dto/
        │   │   ├── entity/
        │   │   ├── mapper/
        │   │   ├── repository/
        │   │   ├── service/
        │   │   └── storage/
        │   │
        │   ├── project/
        │   │   ├── controller/
        │   │   ├── dto/
        │   │   ├── entity/
        │   │   ├── mapper/
        │   │   ├── repository/
        │   │   ├── service/
        │   │   └── storage/
        │   │
        │   └── career/
        │       ├── controller/
        │       ├── dto/
        │       ├── entity/
        │       ├── mapper/
        │       ├── repository/
        │       └── service/
        │
        └── resources/
            ├── application.yml
            └── db/
                └── migration/
```

---

## Technology Stack

### Frontend Development

| Technology | Purpose |
|---|---|
| Angular 20 | Frontend framework |
| TypeScript | Application development |
| SCSS | Styling and responsive layouts |
| RxJS | Reactive programming |
| PDF.js | PDF document rendering |
| EmailJS | Contact form integration |

### Backend Development

| Technology | Purpose |
|---|---|
| Java 21 | Backend programming language |
| Spring Boot 4 | Application framework |
| Spring Web MVC | REST API development |
| Spring Security | Application security |
| Spring Data JPA | Data persistence |
| Hibernate | ORM |
| OAuth2 Resource Server | JWT resource-server support |
| Flyway | Database migrations |
| Maven | Dependency and build management |
| Spring Boot Actuator | Application health monitoring |

### Database & Storage

- MySQL 8.0
- Cloudinary
- Flyway Database Migrations

### DevOps & Cloud

| Technology | Purpose |
|---|---|
| Docker | Containerization |
| Docker Compose | Multi-container orchestration |
| Nginx | Web server and reverse proxy |
| GitHub Actions | CI/CD automation |
| GitHub Container Registry | Docker image registry |
| SonarCloud | Code quality analysis |
| Microsoft Azure | Cloud infrastructure |
| Azure Container Apps | Application deployment |

---

## CI/CD Pipeline

The project uses GitHub Actions to automate software validation and delivery.

### Continuous Integration (CI)

Triggered by repository pushes and pull requests.

**Frontend Pipeline**

1. Checkout source code.
2. Install Node.js 22 dependencies.
3. Execute automated Angular tests.
4. Generate frontend coverage reports.
5. Build the Angular production application.

**Backend Pipeline**

1. Checkout source code.
2. Configure Java 21 and Maven.
3. Execute Maven build and automated tests.
4. Generate backend test and coverage reports.
5. Run SonarCloud quality analysis.
6. Evaluate the configured Quality Gate.

### Continuous Deployment (CD)

The deployment workflow runs after a successful CI execution for a push to the main branch.

1. Verify the commit validated by CI.
2. Build the frontend Docker image.
3. Build the backend Docker image.
4. Publish both images to GitHub Container Registry.
5. Authenticate with Azure using OpenID Connect.
6. Update the backend Azure Container App.
7. Update the frontend Azure Container App.

### Delivery Architecture

```mermaid
flowchart TD

    DEV["Developer Push / Pull Request"]

    CI["GitHub Actions - CI"]

    FE["Frontend Tests & Build"]
    BE["Backend Maven Build & Tests"]

    SONAR["SonarCloud Analysis"]

    CHECK{"CI Successful?"}

    DOCKER["Build Docker Images"]
    GHCR["GitHub Container Registry"]

    AZURE["Azure Authentication - OIDC"]

    BACK["Deploy Backend Container App"]
    FRONT["Deploy Frontend Container App"]

    DEV --> CI

    CI --> FE
    FE --> BE
    BE --> SONAR
    SONAR --> CHECK

    CHECK -->|"Successful main push"| DOCKER

    DOCKER --> GHCR
    GHCR --> AZURE

    AZURE --> BACK
    AZURE --> FRONT
```

---

## Local Installation

### Prerequisites

Make sure the following tools are installed:

- Java Development Kit 21
- Node.js 22
- npm
- Docker
- Docker Compose
- Git

A Cloudinary account is also required for the media integration.

### 1. Clone the Repository

```bash
git clone https://github.com/khalil-dridi/profile-management-platform.git

cd profile-management-platform
```

### 2. Configure Environment Variables

Create a `.env` file at the project root.

```env
# MySQL
MYSQL_DATABASE=profile_management
MYSQL_USER=app_user
MYSQL_PASSWORD=change_this_password
MYSQL_ROOT_PASSWORD=change_this_root_password

# Administrator
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=change_this_admin_password

# JWT
JWT_SECRET=replace_with_a_random_secret_of_at_least_32_bytes

# CORS
CORS_ALLOWED_ORIGINS=http://localhost:8080

# Cloudinary
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret

# Local HTTP development
APP_SECURITY_COOKIE_SECURE=false
```

**Important:** Replace all example values with your own credentials. Never commit real passwords, API secrets or JWT keys to GitHub.

The JWT secret must provide at least 32 bytes of key material.

### 3. Build and Start the Application

From the repository root:

```bash
docker compose up --build -d
```

### 4. Check Running Containers

```bash
docker compose ps
```

### 5. Access the Application

Open the following address in your browser:

```text
http://localhost:8080
```

The frontend is served by Nginx, which also forwards API requests to the Spring Boot backend.

### 6. View Application Logs

```bash
docker compose logs -f
```

To stop the application:

```bash
docker compose down
```

---

## Testing & Code Quality

The project integrates automated testing and static code analysis.

### Frontend Tests

```bash
cd frontend

npm ci

npm test -- --watch=false --browsers=ChromeHeadless --code-coverage
```

### Backend Tests

```bash
cd backend

mvn clean verify
```

### Code Quality

SonarCloud is integrated into the CI workflow to analyze:

- Code quality.
- Potential bugs.
- Code smells.
- Security-related findings.
- Test coverage.

The coverage reports from the frontend and backend are integrated into the analysis pipeline.

---

## Repository Structure

```text
profile-management-platform/
│
├── .github/
│   └── workflows/
│       ├── ci.yml
│       └── cd.yml
│
├── backend/
│   ├── src/
│   ├── Dockerfile
│   └── pom.xml
│
├── frontend/
│   ├── src/
│   ├── nginx/
│   ├── Dockerfile
│   └── package.json
│
├── docs/
│   ├── architecture/
│   ├── diagrams/
│   ├── requirements/
│   └── images/
│
├── infra/
│   ├── docker/
│   └── nginx/
│
├── docker-compose.yml
├── sonar-project.properties
└── README.md
```

---

## Author

<div align="center">

### Khalil Dridi

Software Engineering Student  
Java Backend & Full-Stack Development

<br>

[![GitHub](https://img.shields.io/badge/GitHub-khalil--dridi-181717?logo=github)](https://github.com/khalil-dridi)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-Khalil%20Dridi-0A66C2?logo=linkedin)](https://www.linkedin.com/in/khalil-dridi-b2322844a/)

</div>