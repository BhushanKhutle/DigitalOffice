package work.digitaloffice.hr;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SalaryRecordRepository extends JpaRepository<SalaryRecord, Long> {

    List<SalaryRecord> findByBusinessIdAndSalaryMonth(Long businessId, String salaryMonth);

    Optional<SalaryRecord> findByBusinessIdAndEmployeeIdAndSalaryMonth(Long businessId, Long employeeId, String month);

    Optional<SalaryRecord> findByIdAndBusinessId(Long id, Long businessId);
}
