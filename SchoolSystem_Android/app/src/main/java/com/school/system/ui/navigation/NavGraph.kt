package com.school.system.ui.navigation

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import androidx.navigation.NavHostController
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.navArgument
import com.school.system.ui.screens.DashboardScreen
import com.school.system.ui.screens.GradeRegisterScreen
import com.school.system.ui.screens.SettingsScreen
import com.school.system.ui.screens.QrScannerScreen
import com.school.system.ui.screens.ScheduleScreen
import com.school.system.ui.screens.SmartBellScreen
import com.school.system.ui.screens.RoleSelectionScreen
import com.school.system.ui.screens.PrincipalOnboardingScreen

import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import com.school.system.ui.screens.SplashScreen
import com.school.system.ui.screens.TeacherPortalScreen
import com.school.system.ui.screens.OnboardingScreen
import com.school.system.ui.screens.SettingsViewModel
import com.school.system.directorate.DirectorateCloudRepository
import com.school.system.directorate.DirectorateDashboardScreen
import com.school.system.directorate.DirectorateLoginScreen
import com.school.system.utils.AppRole
import com.school.system.utils.RoleManager
import androidx.hilt.navigation.compose.hiltViewModel
import kotlinx.coroutines.launch

@Composable
fun SchoolSystemNavHost(
    navController: NavHostController,
    isAppLockEnabled: Boolean,
    onAppLockEnabledChange: (Boolean) -> Unit
) {
    val settingsViewModel: SettingsViewModel = hiltViewModel()
    val config by settingsViewModel.config.collectAsState()
    val context = LocalContext.current
    val studentSessionManager = remember { com.example.theboss.data.local.SessionManager(context) }
    val securityLockState by settingsViewModel.syncManager.securityLockState.collectAsState()
    val coroutineScope = androidx.compose.runtime.rememberCoroutineScope()

    val currentActiveRole = RoleManager.getSelectedRole(context)

    androidx.compose.runtime.LaunchedEffect(currentActiveRole) {
        if (currentActiveRole == AppRole.TEACHER || currentActiveRole == AppRole.PRINCIPAL) {
            settingsViewModel.syncManager.validateSessionIntegrity()
        }
    }

    if (config == null) {
        Box(
            modifier = Modifier.fillMaxSize(),
            contentAlignment = Alignment.Center
        ) {
            CircularProgressIndicator()
        }
        return
    }

    if (currentActiveRole == AppRole.TEACHER || currentActiveRole == AppRole.PRINCIPAL) {
        (securityLockState as? com.school.system.data.SecurityLockState.Locked)?.let { locked ->
            com.school.system.ui.components.SessionSecurityLockDialog(
                lockedState = locked,
                onVerifyNewCode = { newCode ->
                    coroutineScope.launch {
                        val ok = settingsViewModel.syncManager.connectAndPairQr(newCode)
                        if (ok) {
                            settingsViewModel.syncManager.validateSessionIntegrity()
                            android.widget.Toast.makeText(context, "تم ربط المدرسة بالرمز الجديد بنجاح ✓", android.widget.Toast.LENGTH_LONG).show()
                        } else {
                            android.widget.Toast.makeText(context, "الرمز الجديد غير صحيح أو تعذر التحقق", android.widget.Toast.LENGTH_LONG).show()
                        }
                    }
                },
                onSwitchOffline = {
                    coroutineScope.launch {
                        settingsViewModel.syncManager.purgeEnrolledSchoolData(context)
                        RoleManager.resetToRoleSelection(context)
                        navController.navigate("role_selection") {
                            popUpTo(0) { inclusive = true }
                        }
                        android.widget.Toast.makeText(context, "تم التحول للوضع المحلي ومسح الشعب بنجاح 👤", android.widget.Toast.LENGTH_LONG).show()
                    }
                },
                onScanQr = {
                    navController.navigate("qr_scanner")
                },
                onReturnToRoleSelection = {
                    RoleManager.resetToRoleSelection(context)
                    navController.navigate("role_selection") {
                        popUpTo(0) { inclusive = true }
                    }
                }
            )
        }
    }

    NavHost(
        navController = navController,
        startDestination = "splash",
        modifier = Modifier
            .fillMaxSize()
            .windowInsetsPadding(WindowInsets.safeDrawing)
    ) {
        composable("splash") {
            SplashScreen(
                onAnimationFinished = {
                    val role = RoleManager.getSelectedRole(context)
                    val isLocked = RoleManager.isRoleLocked(context)

                    if (role == null) {
                        navController.navigate("role_selection") {
                            popUpTo("splash") { inclusive = true }
                        }
                        return@SplashScreen
                    }

                    if (role == AppRole.TEACHER) {
                        settingsViewModel.setTeacherRole()
                    }
                    val nextRoute = when (role) {
                        AppRole.TEACHER -> if (config?.isActivated == true) "dashboard" else if (isLocked) "onboarding" else "role_selection"
                        AppRole.STUDENT -> if (studentSessionManager.isSchoolConfigured()) "student_schedule" else if (isLocked) "student_onboarding" else "role_selection"
                        AppRole.PRINCIPAL -> if (config?.isActivated == true && config?.role == "supervisor") "dashboard" else if (isLocked) "principal_onboarding" else "role_selection"
                        AppRole.DIRECTORATE -> if (DirectorateCloudRepository.hasSavedSession(context)) "directorate_dashboard" else if (isLocked) "directorate_login" else "role_selection"
                    }
                    navController.navigate(nextRoute) {
                        popUpTo("splash") { inclusive = true }
                    }
                }
            )
        }

        composable("role_selection") {
            RoleSelectionScreen(
                onSelectTeacher = {
                    settingsViewModel.setTeacherRole()
                    val dest = if (config?.isActivated == true) "dashboard" else "onboarding"
                    navController.navigate(dest) {
                        popUpTo("role_selection") { inclusive = true }
                    }
                },
                onSelectStudent = {
                    val dest = if (studentSessionManager.isSchoolConfigured()) "student_schedule" else "student_onboarding"
                    navController.navigate(dest) {
                        popUpTo("role_selection") { inclusive = true }
                    }
                },
                onSelectPrincipal = {
                    val dest = if (config?.isActivated == true && config?.role == "supervisor") "dashboard" else "principal_onboarding"
                    navController.navigate(dest) {
                        popUpTo("role_selection") { inclusive = true }
                    }
                },
                onSelectDirectorate = {
                    val dest = if (DirectorateCloudRepository.hasSavedSession(context)) "directorate_dashboard" else "directorate_login"
                    navController.navigate(dest) {
                        popUpTo("role_selection") { inclusive = true }
                    }
                },
                onDirectDashboard = {
                    navController.navigate("dashboard") {
                        popUpTo("role_selection") { inclusive = true }
                    }
                },
                onDirectDirectorateDashboard = {
                    navController.navigate("directorate_dashboard") {
                        popUpTo("role_selection") { inclusive = true }
                    }
                },
                onDirectStudentJoin = {
                    navController.navigate("student_join_request") {
                        popUpTo("role_selection") { inclusive = true }
                    }
                },
                onDirectStudentIndependent = {
                    navController.navigate("student_schedule") {
                        popUpTo("role_selection") { inclusive = true }
                    }
                },
                onScanQr = {
                    navController.navigate("qr_scanner")
                },
                navController = navController,
                settingsViewModel = settingsViewModel
            )
        }

        // ==================== ISOLATED DIRECTORATE STAFFING PORTAL (4TH GATE) ====================
        composable("directorate_login") {
            DirectorateLoginScreen(
                onLoginSuccess = {
                    navController.navigate("directorate_dashboard") {
                        popUpTo("directorate_login") { inclusive = true }
                    }
                },
                onBackToRoleSelection = {
                    navController.navigate("role_selection") {
                        popUpTo(0) { inclusive = true }
                    }
                },
                onNavigateToQrScanner = {
                    navController.navigate("qr_scanner")
                },
                navController = navController
            )
        }

        composable("directorate_dashboard") {
            DirectorateDashboardScreen(
                onLogoutToRoleSelection = {
                    navController.navigate("role_selection") {
                        popUpTo(0) { inclusive = true }
                    }
                },
                onRequireReLogin = {
                    navController.navigate("directorate_login") {
                        popUpTo("directorate_dashboard") { inclusive = true }
                    }
                }
            )
        }

        // ==================== PRINCIPAL / SUPERVISOR ONBOARDING ====================
        composable("principal_onboarding") {
            PrincipalOnboardingScreen(
                onActivationComplete = {
                    RoleManager.lockRole(context, AppRole.PRINCIPAL)
                    navController.navigate("dashboard") {
                        popUpTo("principal_onboarding") { inclusive = true }
                    }
                },
                onNavigateToQrScanner = {
                    navController.navigate("qr_scanner")
                },
                onNavigateToRoleSelection = {
                    RoleManager.resetToRoleSelection(context)
                    navController.navigate("role_selection") {
                        popUpTo(0) { inclusive = true }
                    }
                },
                navController = navController
            )
        }

        // ==================== TEACHER / ADMIN ROUTES ====================
        composable("onboarding") {
            OnboardingScreen(
                onActivationComplete = {
                    RoleManager.lockRole(context, AppRole.TEACHER)
                    navController.navigate("dashboard") {
                        popUpTo("onboarding") { inclusive = true }
                    }
                },
                onNavigateToQrScanner = {
                    navController.navigate("qr_scanner")
                },
                onNavigateToRoleSelection = {
                    RoleManager.resetToRoleSelection(context)
                    navController.navigate("role_selection") {
                        popUpTo(0) { inclusive = true }
                    }
                },
                navController = navController
            )
        }

        composable("portal") {
            TeacherPortalScreen(
                config = config ?: com.school.system.data.model.SchoolConfig(),
                onStartSession = { grade, section, subject, isVerified ->
                    val g = android.net.Uri.encode(grade.replace("/", "___"))
                    val s = android.net.Uri.encode(section.replace("/", "___"))
                    val sub = android.net.Uri.encode(subject.replace("/", "___"))
                    navController.navigate("grades/$g/$s/$sub")
                }
            )
        }

        composable("dashboard") {
            DashboardScreen(
                onNavigateToGrades = { grade, section, subject ->
                    val g = android.net.Uri.encode(grade.replace("/", "___"))
                    val s = android.net.Uri.encode(section.replace("/", "___"))
                    val sub = android.net.Uri.encode(subject.replace("/", "___"))
                    navController.navigate("grades/$g/$s/$sub")
                },
                onNavigateToSettings = {
                    navController.navigate("settings")
                },
                onNavigateToSchedule = {
                    navController.navigate("schedule")
                },
                onNavigateToSmartBell = {
                    navController.navigate("smart_bell")
                },
                onNavigateToHomeworkHub = {
                    navController.navigate("homework_hub")
                },
            )
        }

        composable("homework_hub") {
            com.school.system.ui.screens.HomeworkHubScreen(
                onBack = { navController.popBackStack() }
            )
        }

        composable("settings") {
            SettingsScreen(
                onBack = { navController.popBackStack() },
                onNavigateToQrScanner = { navController.navigate("qr_scanner") },
                isAppLockEnabled = isAppLockEnabled,
                onAppLockEnabledChange = onAppLockEnabledChange,
                navController = navController
            )
        }

        composable("schedule") {
            val dashboardViewModel: com.school.system.ui.screens.DashboardViewModel = hiltViewModel()
            ScheduleScreen(
                syncManager = dashboardViewModel.syncManager,
                onBack = { navController.popBackStack() },
                onNavigateToGrades = { grade, section, subject ->
                    val g = android.net.Uri.encode(grade.replace("/", "___"))
                    val s = android.net.Uri.encode(section.replace("/", "___"))
                    val sub = android.net.Uri.encode(subject.replace("/", "___"))
                    navController.navigate("grades/$g/$s/$sub")
                }
            )
        }

        composable("qr_scanner") {
            QrScannerScreen(
                onCodeScanned = { code ->
                    navController.previousBackStackEntry?.savedStateHandle?.set("scanned_code", code)
                    navController.popBackStack()
                },
                onBack = { navController.popBackStack() }
            )
        }

        composable("smart_bell") {
            SmartBellScreen(
                onBack = { navController.popBackStack() }
            )
        }
        
        composable(
            route = "grades/{grade}/{section}/{subject}",
            arguments = listOf(
                navArgument("grade") { type = NavType.StringType },
                navArgument("section") { type = NavType.StringType },
                navArgument("subject") { type = NavType.StringType }
            )
        ) { backStackEntry ->
            val rawGrade = backStackEntry.arguments?.getString("grade") ?: ""
            val rawSection = backStackEntry.arguments?.getString("section") ?: ""
            val rawSubject = backStackEntry.arguments?.getString("subject") ?: ""

            val grade = android.net.Uri.decode(rawGrade).replace("___", "/")
            val section = android.net.Uri.decode(rawSection).replace("___", "/")
            val subject = android.net.Uri.decode(rawSubject).replace("___", "/")
            
            GradeRegisterScreen(
                grade = grade,
                section = section,
                subject = subject,
                onBack = { navController.popBackStack() }
            )
        }

        // ==================== STUDENT / GUARDIAN ROUTES ====================
        composable("student_onboarding") {
            com.example.theboss.ui.auth.OnboardingScreen(
                onNavigateToJoin = {
                    navController.navigate("student_join_request") {
                        popUpTo("student_onboarding") { inclusive = true }
                    }
                },
                onNavigateToDashboard = {
                    navController.navigate("student_schedule") {
                        popUpTo("student_onboarding") { inclusive = true }
                    }
                },
                onNavigateToRoleSelection = {
                    RoleManager.resetToRoleSelection(context)
                    navController.navigate("role_selection") {
                        popUpTo(0) { inclusive = true }
                    }
                }
            )
        }

        composable("student_join_request") {
            com.example.theboss.ui.auth.JoinRequestScreen(
                onNavigateToPending = {
                    navController.navigate("student_schedule") {
                        popUpTo("student_join_request") { inclusive = true }
                    }
                },
                onNavigateToQrScanner = {
                    navController.navigate("student_qr_scanner")
                },
                onNavigateToRoleSelection = {
                    RoleManager.resetToRoleSelection(context)
                    navController.navigate("role_selection") {
                        popUpTo(0) { inclusive = true }
                    }
                },
                navController = navController
            )
        }

        composable("student_qr_scanner") {
            com.example.theboss.ui.auth.QrScannerScreen(
                onCodeScanned = { code ->
                    navController.previousBackStackEntry?.savedStateHandle?.set("scanned_code", code)
                    navController.popBackStack()
                },
                onBack = { navController.popBackStack() }
            )
        }

        composable("student_schedule") {
            com.example.theboss.ui.dashboard.StudentTimetableScreen(
                onNavigateToDashboard = { navController.navigate("student_dashboard") },
                onNavigateToSettings = { navController.navigate("student_settings") },
                onBack = if (navController.previousBackStackEntry != null) { { navController.popBackStack() } } else null
            )
        }

        composable("student_dashboard") {
            com.example.theboss.ui.dashboard.MainDashboardScreen(
                onSubjectClick = { id -> navController.navigate("subject_detail/$id") },
                onScheduleClick = { navController.navigate("student_schedule") },
                onExamsClick = { },
                onTutoringClick = { navController.navigate("direct_tutoring") },
                onParentAttendanceClick = { navController.navigate("student_attendance") },
                onSettingsClick = { navController.navigate("student_settings") },
            )
        }

        composable("student_attendance") {
            com.example.theboss.ui.attendance.ParentAttendanceTrackerScreen(
                onBack = { navController.popBackStack() }
            )
        }

        composable("student_settings") {
            com.example.theboss.ui.settings.StudentSettingsScreen(
                onBack = { navController.popBackStack() },
                onNavigateToLogin = {
                    navController.navigate("student_onboarding") {
                        popUpTo(0) { inclusive = true }
                    }
                },
                onNavigateToQrScanner = {
                    navController.navigate("student_qr_scanner")
                },
                isAppLockEnabled = isAppLockEnabled,
                onAppLockEnabledChange = onAppLockEnabledChange,
                navController = navController
            )
        }

        composable("direct_tutoring") {
            com.example.theboss.ui.tutoring.DirectTutoringScreen(
                onBack = { navController.popBackStack() }
            )
        }

        composable("subject_detail/{subjectId}") { backStackEntry ->
            val subjectId = backStackEntry.arguments?.getString("subjectId") ?: ""
            com.example.theboss.ui.subject.SubjectDetailScreen(
                subjectId = subjectId,
                subjectName = "تفاصيل المادة"
            )
        }
    }
}
