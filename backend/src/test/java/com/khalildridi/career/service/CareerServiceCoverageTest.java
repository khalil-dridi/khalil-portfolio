package com.khalildridi.career.service;

import com.khalildridi.career.dto.request.*;
import com.khalildridi.career.entity.*;
import com.khalildridi.career.exception.*;
import com.khalildridi.career.mapper.*;
import com.khalildridi.career.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CareerServiceCoverageTest {
    @Mock SkillRepository skills;
    @Mock ExperienceRepository experiences;
    @Mock EducationRepository education;
    CareerService service;

    @BeforeEach void setUp() {
        service = new CareerService(skills, experiences, education, new SkillMapper(), new ExperienceMapper(), new EducationMapper());
    }

    @Test void listsAndReadsAllCareerTypes() {
        Skill skill = new Skill("Java", "Backend", "Advanced", "java", "https://java.com");
        Experience exp = new Experience("Engineer", "Acme", "Tunis", LocalDate.parse("2020-01-01"), null, true, "Work", null);
        Education edu = new Education("INSAT", "Engineer", "IT", LocalDate.parse("2018-01-01"), LocalDate.parse("2022-01-01"), false, "Study", null);
        when(skills.findAllByOrderByIdAsc()).thenReturn(List.of(skill));
        when(experiences.findAllByOrderByIdAsc()).thenReturn(List.of(exp));
        when(education.findAllByOrderByIdAsc()).thenReturn(List.of(edu));
        assertEquals(1, service.career().skills().size());
        assertEquals("Engineer", service.experienceList().get(0).position());
        assertEquals("INSAT", service.educationList().get(0).institution());

        when(skills.findAllByOrderByIdAsc()).thenReturn(List.of());
        when(experiences.findAllByOrderByIdAsc()).thenReturn(List.of());
        when(education.findAllByOrderByIdAsc()).thenReturn(List.of());
        assertTrue(service.career().skills().isEmpty());
    }

    @Test void findsExistingAndMissingExperienceAndEducation() {
        Experience exp = new Experience("Engineer", null, null, null, null, null, null, null);
        Education edu = new Education("INSAT", null, null, null, null, null, null, null);
        when(experiences.findById(1L)).thenReturn(Optional.of(exp));
        when(education.findById(2L)).thenReturn(Optional.of(edu));
        assertEquals("Engineer", service.experience(1L).position());
        assertEquals("INSAT", service.education(2L).institution());
        when(experiences.findById(9L)).thenReturn(Optional.empty());
        when(education.findById(9L)).thenReturn(Optional.empty());
        assertThrows(ExperienceNotFoundException.class, () -> service.experience(9L));
        assertThrows(EducationNotFoundException.class, () -> service.education(9L));
    }

    @Test void createsExperienceAndEducationAndRejectsReversedEducation() {
        ExperienceRequest validExperience = new ExperienceRequest(" Engineer ", " Acme ", null, LocalDate.parse("2020-01-01"), LocalDate.parse("2020-01-01"), false, null, null);
        EducationRequest validEducation = new EducationRequest(" INSAT ", null, null, null, null, true, null, null);
        when(experiences.save(any())).thenAnswer(i -> i.getArgument(0));
        when(education.save(any())).thenAnswer(i -> i.getArgument(0));
        assertEquals("Engineer", service.create(validExperience).position());
        assertEquals("INSAT", service.create(validEducation).institution());

        EducationRequest reversed = new EducationRequest("INSAT", null, null, LocalDate.parse("2025-01-01"), LocalDate.parse("2024-12-31"), false, null, null);
        assertThrows(IllegalArgumentException.class, () -> service.create(reversed));
        verify(education, times(1)).save(any());    }

    @Test void updatesAndDeletesAllCareerTypes() {
        Skill skill = new Skill("Old", null, null, null, null);
        Experience exp = new Experience("Old", null, null, null, null, null, null, null);
        Education edu = new Education("Old", null, null, null, null, null, null, null);
        when(skills.findById(1L)).thenReturn(Optional.of(skill));
        when(experiences.findById(2L)).thenReturn(Optional.of(exp));
        when(education.findById(3L)).thenReturn(Optional.of(edu));
        when(skills.save(any())).thenAnswer(i -> i.getArgument(0));
        when(experiences.save(any())).thenAnswer(i -> i.getArgument(0));
        when(education.save(any())).thenAnswer(i -> i.getArgument(0));

        assertEquals("Java", service.updateSkill(1L, new SkillRequest(" Java ", null, null, null, null)).name());
        assertEquals("Engineer", service.updateExperience(2L, new ExperienceRequest(" Engineer ", null, null, null, null, null, null, null)).position());
        assertEquals("INSAT", service.updateEducation(3L, new EducationRequest(" INSAT ", null, null, null, null, null, null, null)).institution());

        service.deleteSkill(1L); service.deleteExperience(2L); service.deleteEducation(3L);
        verify(skills).delete(skill); verify(experiences).delete(exp); verify(education).delete(edu);
    }

    @Test void missingItemsBlockUpdatesAndDeletes() {
        when(skills.findById(9L)).thenReturn(Optional.empty());
        when(experiences.findById(9L)).thenReturn(Optional.empty());
        when(education.findById(9L)).thenReturn(Optional.empty());
        SkillRequest skillRequest = new SkillRequest("Java", null, null, null, null);
        ExperienceRequest experienceRequest = new ExperienceRequest("Engineer", null, null, null, null, null, null, null);
        EducationRequest educationRequest = new EducationRequest("INSAT", null, null, null, null, null, null, null);
        assertThrows(SkillNotFoundException.class, () -> service.updateSkill(9L, skillRequest));
        assertThrows(ExperienceNotFoundException.class, () -> service.updateExperience(9L, experienceRequest));
        assertThrows(EducationNotFoundException.class, () -> service.updateEducation(9L, educationRequest));
        assertThrows(SkillNotFoundException.class, () -> service.deleteSkill(9L));
        assertThrows(ExperienceNotFoundException.class, () -> service.deleteExperience(9L));
        assertThrows(EducationNotFoundException.class, () -> service.deleteEducation(9L));
        verify(skills, never()).save(any());
        verify(skills, never()).delete(any());

        verify(experiences, never()).save(any());
        verify(experiences, never()).delete(any());

        verify(education, never()).save(any());
        verify(education, never()).delete(any());
    }

    @Test void rejectsReversedExperienceAndEducationOnUpdateBeforeLookup() {
        ExperienceRequest experience = new ExperienceRequest("Engineer", null, null, LocalDate.parse("2025-01-01"), LocalDate.parse("2024-01-01"), null, null, null);
        EducationRequest educationRequest = new EducationRequest("INSAT", null, null, LocalDate.parse("2025-01-01"), LocalDate.parse("2024-01-01"), null, null, null);
        assertThrows(IllegalArgumentException.class, () -> service.updateExperience(1L, experience));
        assertThrows(IllegalArgumentException.class, () -> service.updateEducation(1L, educationRequest));
        verifyNoInteractions(experiences, education);
    }
}
