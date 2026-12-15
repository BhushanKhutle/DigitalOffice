package work.digitaloffice.hr;

import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface EmployeeRepository extends JpaRepository<Employee, Long> {

    List<Employee> findByBusinessIdOrderByNameAsc(Long businessId);

    List<Employee> findByBusinessIdAndActiveTrueOrderByNameAsc(Long businessId);

    Optional<Employee> findByIdAndBusinessId(Long id, Long businessId);

    @Query("select e from Employee e where e.businessId = :businessId and "
            + "(:q is null or lower(e.name) like :q or "
            + "lower(coalesce(e.employeeCode, '')) like :q or "
            + "lower(coalesce(e.phone, '')) like :q)")
    Page<Employee> searchPage(
            @Param("businessId") Long businessId,
            @Param("q") String q,
            Pageable pageable);
}
