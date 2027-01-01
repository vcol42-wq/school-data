package com.theprincipal.keygen.ui

import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.theprincipal.keygen.data.CloudSchoolControlClient
import com.theprincipal.keygen.data.LicenseStorage
import com.theprincipal.keygen.logic.LicenseGeneratorEngine
import com.theprincipal.keygen.model.IssuedLicense
import com.theprincipal.keygen.model.OrgDistrictOption
import com.theprincipal.keygen.model.OrgGeneralDirectorateOption
import com.theprincipal.keygen.model.OrgHierarchyRegistry
import com.theprincipal.keygen.model.OrgProvinceOption
import com.theprincipal.keygen.model.ProductType
import kotlinx.coroutines.launch
import java.net.URLEncoder

private enum class KeyGenPage(val label: String) {
    GENERATE("إصدار كود"),
    HISTORY("السجل"),
    CLOUD("السحابة")
}

private enum class HistoryFilter(val label: String) {
    ALL("الكل"),
    SCHOOLS("المدارس"),
    STAFFING("الملاك والمديريات")
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun KeyGenApp() {
    val context = LocalContext.current
    val clipboardManager = LocalClipboardManager.current
    val storage = remember { LicenseStorage(context) }
    val coroutineScope = rememberCoroutineScope()

    var currentPage by remember { mutableStateOf(KeyGenPage.GENERATE) }

    // Generator Form State
    var selectedProduct by remember { mutableStateOf(ProductType.THE_PRINCIPAL_DESKTOP) }
    var selectedProvince by remember { mutableStateOf<OrgProvinceOption>(OrgHierarchyRegistry.PROVINCES.first()) }
    var selectedGeneralDirectorate by remember {
        mutableStateOf<OrgGeneralDirectorateOption>(OrgHierarchyRegistry.PROVINCES.first().generalDirectorates.first())
    }
    var selectedDistrict by remember { mutableStateOf<OrgDistrictOption?>(null) }

    var isProvinceDropdownExpanded by remember { mutableStateOf(false) }
    var isGdDropdownExpanded by remember { mutableStateOf(false) }
    var isDistDropdownExpanded by remember { mutableStateOf(false) }

    // Live dynamic sub-directorates from Supabase `org_units`
    val dynamicSubsByGd = remember { mutableStateMapOf<String, List<OrgDistrictOption>>() }
    var isLoadingSubs by remember { mutableStateOf(false) }
    var subsLoadError by remember { mutableStateOf<String?>(null) }

    // Add Sub-Directorate Dialog State
    var showAddSubDialog by remember { mutableStateOf(false) }
    var newSubNameInput by remember { mutableStateOf("") }
    var isCreatingSub by remember { mutableStateOf(false) }
    var addSubError by remember { mutableStateOf<String?>(null) }

    // Beneficiary Info State
    var clientName by remember { mutableStateOf("") }
    var clientPhone by remember { mutableStateOf("") }
    var selectedPayment by remember { mutableStateOf("زين كاش (ZainCash) 🇮🇶") }
    var notes by remember { mutableStateOf("") }
    var showOptionalDetails by remember { mutableStateOf(false) }

    // Generated Result Modal + History State
    var generatedLicenseDialog by remember { mutableStateOf<IssuedLicense?>(null) }
    var pendingDeleteLicense by remember { mutableStateOf<IssuedLicense?>(null) }
    var historyList by remember { mutableStateOf(storage.getAllLicenses()) }
    var searchQuery by remember { mutableStateOf("") }
    var historyFilter by remember { mutableStateOf(HistoryFilter.ALL) }

    val paymentOptions = listOf(
        "زين كاش (ZainCash) 🇮🇶",
        "كي كارد / الرافدين",
        "حوالة مباشرة",
        "ترخيص رسمي"
    )

    val availableProvinces = remember(selectedProduct) {
        OrgHierarchyRegistry.provincesForProduct(selectedProduct)
    }
    val availableGeneralDirectorates = remember(selectedProvince) {
        selectedProvince.generalDirectorates
    }
    val currentDynamicSubs = dynamicSubsByGd[selectedGeneralDirectorate.code].orEmpty()
    val availableDistricts = remember(selectedProduct, selectedGeneralDirectorate, currentDynamicSubs) {
        OrgHierarchyRegistry.buildSubDirectorateOptions(
            product = selectedProduct,
            gd = selectedGeneralDirectorate,
            dynamicSubs = currentDynamicSubs
        )
    }

    fun refreshHistory() {
        historyList = storage.getAllLicenses()
    }

    fun loadSubDirectoratesFor(gdCode: String, forceRefresh: Boolean = false) {
        if (gdCode == "IQ" || gdCode == "ALL") {
            subsLoadError = null
            return
        }
        if (!forceRefresh && dynamicSubsByGd.containsKey(gdCode)) {
            subsLoadError = null
            return
        }
        coroutineScope.launch {
            isLoadingSubs = true
            subsLoadError = null
            val res = CloudSchoolControlClient.fetchSubDirectorates(gdCode)
            isLoadingSubs = false
            res.onSuccess { list ->
                dynamicSubsByGd[gdCode] = list
            }.onFailure { err ->
                subsLoadError = err.message ?: "تعذر جلب المديريات الفرعية من السحابة"
            }
        }
    }

    LaunchedEffect(selectedProduct) {
        if (selectedProvince !in availableProvinces) {
            selectedProvince = availableProvinces.first()
            selectedGeneralDirectorate = selectedProvince.generalDirectorates.first()
        }
        if (selectedGeneralDirectorate !in selectedProvince.generalDirectorates) {
            selectedGeneralDirectorate = selectedProvince.generalDirectorates.first()
        }
        if (selectedGeneralDirectorate.code == "IQ") {
            selectedDistrict = OrgHierarchyRegistry.NATIONAL_ALL_OPTION
        } else if (selectedDistrict != null && selectedDistrict !in availableDistricts) {
            selectedDistrict = null
        }
    }

    LaunchedEffect(selectedGeneralDirectorate.code) {
        if (selectedGeneralDirectorate.code == "IQ") {
            selectedDistrict = OrgHierarchyRegistry.NATIONAL_ALL_OPTION
        } else {
            loadSubDirectoratesFor(selectedGeneralDirectorate.code, forceRefresh = false)
        }
    }

    fun buildShareMessage(lic: IssuedLicense): String {
        val orgScopeLine = when {
            lic.governorateName.isNotBlank() && lic.districtName.isNotBlank() ->
                "\n🏛️ النطاق الإداري المختوم: ${lic.governorateName} — ${lic.districtName}"
            lic.governorateName.isNotBlank() ->
                "\n🏛️ النطاق الإداري المختوم: ${lic.governorateName}"
            else -> ""
        }
        return """
مرحباً إدارة (${lic.clientName}) المحترمين،
تم بنجاح إصدار وتوثيق الكود الرسمي الخاص بكم: ${lic.productName}.$orgScopeLine

🔑 الرمز المعتمد والمختوم رسمياً:
${lic.licenseKey}

💻 رابط تنزيل برنامج الإدارة المدرسية (Windows 10/11):
https://apps.microsoft.com/detail/9P0SWQHDT4H5

📢 قناة المنظومة الرسمية على واتساب:
https://whatsapp.com/channel/0029Vb9C7bs0QeaggKCbuI0J

✉️ البريد الإلكتروني للدعم الفني:
vcol42@gmail.com
        """.trimIndent()
    }

    fun openWhatsApp(lic: IssuedLicense) {
        try {
            val encoded = URLEncoder.encode(buildShareMessage(lic), "UTF-8")
            val phone = lic.clientPhone.trim().replace(Regex("[^0-9]"), "")
            val url = if (phone.isNotEmpty()) {
                val formattedPhone = if (phone.startsWith("07")) "964" + phone.substring(1) else phone
                "https://api.whatsapp.com/send?phone=$formattedPhone&text=$encoded"
            } else {
                "https://api.whatsapp.com/send?text=$encoded"
            }
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        } catch (_: Exception) {
            Toast.makeText(context, "يرجى التأكد من تثبيت تطبيق واتساب", Toast.LENGTH_SHORT).show()
        }
    }

    fun shareGeneric(text: String) {
        try {
            val sendIntent = Intent().apply {
                action = Intent.ACTION_SEND
                putExtra(Intent.EXTRA_TEXT, text)
                type = "text/plain"
            }
            val shareIntent = Intent.createChooser(sendIntent, "مشاركة الكود الرسمي")
            shareIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(shareIntent)
        } catch (_: Exception) {
            Toast.makeText(context, "تعذر فتح قائمة المشاركة", Toast.LENGTH_SHORT).show()
        }
    }

    val fieldColors = OutlinedTextFieldDefaults.colors(
        focusedBorderColor = Color(0xFF38BDF8),
        unfocusedBorderColor = Color(0xFF334155),
        focusedTextColor = Color.White,
        unfocusedTextColor = Color.White,
        focusedContainerColor = Color(0xFF070C17),
        unfocusedContainerColor = Color(0xFF070C17)
    )

    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
        Scaffold(
            containerColor = Color(0xFF080D18),
            topBar = {
                Surface(
                    color = Color(0xFF0F172A),
                    shadowElevation = 6.dp
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .statusBarsPadding()
                            .padding(horizontal = 16.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Surface(
                                color = Color(0xFFF59E0B).copy(alpha = 0.2f),
                                shape = CircleShape,
                                border = BorderStroke(1.dp, Color(0xFFF59E0B).copy(alpha = 0.6f)),
                                modifier = Modifier.size(38.dp)
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Text("👑", fontSize = 18.sp)
                                }
                            }
                            Spacer(Modifier.width(10.dp))
                            Column {
                                Text(
                                    text = "مولّد الأكواد الرسمي",
                                    color = Color.White,
                                    fontWeight = FontWeight.Black,
                                    fontSize = 15.sp
                                )
                                Text(
                                    text = when (currentPage) {
                                        KeyGenPage.GENERATE -> "إصدار تراخيص المدارس ومفاتيح الملاك والمديريات"
                                        KeyGenPage.HISTORY -> "سجل الأكواد المُصدَرة (${historyList.size})"
                                        KeyGenPage.CLOUD -> "التحكم السحابي بالمدارس والإشعارات"
                                    },
                                    color = Color(0xFF94A3B8),
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                        }

                        Surface(
                            color = Color(0xFF10B981).copy(alpha = 0.16f),
                            shape = RoundedCornerShape(10.dp),
                            border = BorderStroke(1.dp, Color(0xFF10B981).copy(alpha = 0.4f))
                        ) {
                            Text(
                                text = "محمي 🔒",
                                color = Color(0xFF34D399),
                                fontSize = 10.5.sp,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                            )
                        }
                    }
                }
            },
            bottomBar = {
                NavigationBar(
                    containerColor = Color(0xFF0F172A),
                    tonalElevation = 8.dp
                ) {
                    NavigationBarItem(
                        selected = currentPage == KeyGenPage.GENERATE,
                        onClick = { currentPage = KeyGenPage.GENERATE },
                        icon = { Icon(Icons.Default.Key, contentDescription = null) },
                        label = { Text("إصدار كود", fontWeight = FontWeight.Bold, fontSize = 11.5.sp) },
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = Color(0xFF0F172A),
                            selectedTextColor = Color(0xFFFBBF24),
                            indicatorColor = Color(0xFFF59E0B),
                            unselectedIconColor = Color(0xFF94A3B8),
                            unselectedTextColor = Color(0xFF94A3B8)
                        )
                    )
                    NavigationBarItem(
                        selected = currentPage == KeyGenPage.HISTORY,
                        onClick = {
                            refreshHistory()
                            currentPage = KeyGenPage.HISTORY
                        },
                        icon = {
                            BadgedBox(
                                badge = {
                                    if (historyList.isNotEmpty()) {
                                        Badge(containerColor = Color(0xFF0284C7)) {
                                            Text("${historyList.size}", color = Color.White, fontSize = 9.sp)
                                        }
                                    }
                                }
                            ) {
                                Icon(Icons.Default.History, contentDescription = null)
                            }
                        },
                        label = { Text("السجل", fontWeight = FontWeight.Bold, fontSize = 11.5.sp) },
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = Color(0xFF0F172A),
                            selectedTextColor = Color(0xFFFBBF24),
                            indicatorColor = Color(0xFFF59E0B),
                            unselectedIconColor = Color(0xFF94A3B8),
                            unselectedTextColor = Color(0xFF94A3B8)
                        )
                    )
                    NavigationBarItem(
                        selected = currentPage == KeyGenPage.CLOUD,
                        onClick = { currentPage = KeyGenPage.CLOUD },
                        icon = { Icon(Icons.Default.Cloud, contentDescription = null) },
                        label = { Text("السحابة", fontWeight = FontWeight.Bold, fontSize = 11.5.sp) },
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = Color(0xFF0F172A),
                            selectedTextColor = Color(0xFFFBBF24),
                            indicatorColor = Color(0xFFF59E0B),
                            unselectedIconColor = Color(0xFF94A3B8),
                            unselectedTextColor = Color(0xFF94A3B8)
                        )
                    )
                }
            }
        ) { padding ->
            when (currentPage) {
                // ==================== PAGE 1: CLEAN 3-STEP KEY GENERATOR ====================
                KeyGenPage.GENERATE -> {
                    LazyColumn(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(padding)
                            .padding(horizontal = 14.dp),
                        contentPadding = PaddingValues(vertical = 14.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        // STEP 1: Target Code Type (Clean 3-Option Segmented Selector)
                        item {
                            SectionCard(
                                stepNumber = "1",
                                title = "نوع الكود المطلوب",
                                accent = Color(0xFFF59E0B)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    val items = listOf(
                                        Triple(ProductType.THE_PRINCIPAL_DESKTOP, "🏛️ مدرسة", Color(0xFF2563EB)),
                                        Triple(ProductType.DIRECTORATE_PRIMARY_STAFFING, "📘 ملاك ابتدائي", Color(0xFFD97706)),
                                        Triple(ProductType.DIRECTORATE_SECONDARY_STAFFING, "🎓 ملاك ثانوي", Color(0xFF7C3AED))
                                    )
                                    items.forEach { (prod, label, color) ->
                                        val isSel = selectedProduct == prod
                                        Surface(
                                            onClick = {
                                                selectedProduct = prod
                                                if (clientName.isBlank() ||
                                                    clientName.startsWith("ملاك ابتدائي") ||
                                                    clientName.startsWith("ملاك ثانوي")
                                                ) {
                                                    clientName = when (prod) {
                                                        ProductType.DIRECTORATE_PRIMARY_STAFFING -> "ملاك ابتدائي"
                                                        ProductType.DIRECTORATE_SECONDARY_STAFFING -> "ملاك ثانوي"
                                                        else -> ""
                                                    }
                                                }
                                            },
                                            shape = RoundedCornerShape(14.dp),
                                            color = if (isSel) color.copy(alpha = 0.25f) else Color(0xFF0A101E),
                                            border = BorderStroke(
                                                if (isSel) 2.dp else 1.dp,
                                                if (isSel) color else Color(0xFF243047)
                                            ),
                                            modifier = Modifier.weight(1f)
                                        ) {
                                            Column(
                                                horizontalAlignment = Alignment.CenterHorizontally,
                                                modifier = Modifier.padding(vertical = 12.dp, horizontal = 4.dp)
                                            ) {
                                                Text(
                                                    text = label,
                                                    color = Color.White,
                                                    fontWeight = FontWeight.Black,
                                                    fontSize = 12.sp,
                                                    textAlign = TextAlign.Center
                                                )
                                                Spacer(Modifier.height(3.dp))
                                                Text(
                                                    text = if (prod == ProductType.THE_PRINCIPAL_DESKTOP) "BOSS-L1" else "${prod.code}-${prod.defaultTier}",
                                                    color = if (isSel) Color(0xFFFDE68A) else Color(0xFF64748B),
                                                    fontSize = 10.sp,
                                                    fontFamily = FontFamily.Monospace,
                                                    fontWeight = FontWeight.Bold
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        // STEP 2: Mandatory National Hierarchy (Province -> General Directorate -> Dynamic Sub-Directorate)
                        item {
                            SectionCard(
                                stepNumber = "2",
                                title = "النطاق الإداري المختوم (الهرمية الوطنية)",
                                accent = Color(0xFF38BDF8)
                            ) {
                                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                    // 2.1 Province
                                    Column {
                                        Text(
                                            text = "المحافظة *",
                                            color = Color(0xFF94A3B8),
                                            fontSize = 11.5.sp,
                                            fontWeight = FontWeight.Bold
                                        )
                                        Spacer(Modifier.height(4.dp))
                                        ExposedDropdownMenuBox(
                                            expanded = isProvinceDropdownExpanded,
                                            onExpandedChange = { isProvinceDropdownExpanded = !isProvinceDropdownExpanded }
                                        ) {
                                            OutlinedTextField(
                                                value = selectedProvince.nameAr,
                                                onValueChange = {},
                                                readOnly = true,
                                                trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = isProvinceDropdownExpanded) },
                                                modifier = Modifier.menuAnchor().fillMaxWidth(),
                                                shape = RoundedCornerShape(12.dp),
                                                colors = fieldColors
                                            )
                                            ExposedDropdownMenu(
                                                expanded = isProvinceDropdownExpanded,
                                                onDismissRequest = { isProvinceDropdownExpanded = false }
                                            ) {
                                                availableProvinces.forEach { prov ->
                                                    DropdownMenuItem(
                                                        text = { Text(prov.nameAr, fontWeight = FontWeight.Bold, fontSize = 13.sp) },
                                                        onClick = {
                                                            selectedProvince = prov
                                                            val firstGd = prov.generalDirectorates.first()
                                                            selectedGeneralDirectorate = firstGd
                                                            selectedDistrict = if (firstGd.code == "IQ") {
                                                                OrgHierarchyRegistry.NATIONAL_ALL_OPTION
                                                            } else null
                                                            isProvinceDropdownExpanded = false
                                                        }
                                                    )
                                                }
                                            }
                                        }
                                    }

                                    // 2.2 General Directorate
                                    if (selectedGeneralDirectorate.code != "IQ") {
                                        Column {
                                            Text(
                                                text = "المديرية العامة للتربية *",
                                                color = Color(0xFF94A3B8),
                                                fontSize = 11.5.sp,
                                                fontWeight = FontWeight.Bold
                                            )
                                            Spacer(Modifier.height(4.dp))
                                            if (availableGeneralDirectorates.size > 1) {
                                                ExposedDropdownMenuBox(
                                                    expanded = isGdDropdownExpanded,
                                                    onExpandedChange = { isGdDropdownExpanded = !isGdDropdownExpanded }
                                                ) {
                                                    OutlinedTextField(
                                                        value = "${selectedGeneralDirectorate.nameAr} [${selectedGeneralDirectorate.code}]",
                                                        onValueChange = {},
                                                        readOnly = true,
                                                        trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = isGdDropdownExpanded) },
                                                        modifier = Modifier.menuAnchor().fillMaxWidth(),
                                                        shape = RoundedCornerShape(12.dp),
                                                        colors = fieldColors
                                                    )
                                                    ExposedDropdownMenu(
                                                        expanded = isGdDropdownExpanded,
                                                        onDismissRequest = { isGdDropdownExpanded = false }
                                                    ) {
                                                        availableGeneralDirectorates.forEach { gd ->
                                                            DropdownMenuItem(
                                                                text = { Text("${gd.nameAr} [${gd.code}]", fontWeight = FontWeight.Bold, fontSize = 12.5.sp) },
                                                                onClick = {
                                                                    selectedGeneralDirectorate = gd
                                                                    selectedDistrict = null
                                                                    isGdDropdownExpanded = false
                                                                }
                                                            )
                                                        }
                                                    }
                                                }
                                            } else {
                                                Surface(
                                                    shape = RoundedCornerShape(12.dp),
                                                    color = Color(0xFF0A1426),
                                                    border = BorderStroke(1.dp, Color(0xFF1E3A8A)),
                                                    modifier = Modifier.fillMaxWidth()
                                                ) {
                                                    Row(
                                                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 11.dp),
                                                        horizontalArrangement = Arrangement.SpaceBetween,
                                                        verticalAlignment = Alignment.CenterVertically
                                                    ) {
                                                        Text(
                                                            text = selectedGeneralDirectorate.nameAr,
                                                            color = Color(0xFF93C5FD),
                                                            fontSize = 12.5.sp,
                                                            fontWeight = FontWeight.Bold
                                                        )
                                                        Surface(
                                                            color = Color(0xFF1E3A8A),
                                                            shape = RoundedCornerShape(6.dp)
                                                        ) {
                                                            Text(
                                                                text = selectedGeneralDirectorate.code,
                                                                color = Color.White,
                                                                fontSize = 10.5.sp,
                                                                fontFamily = FontFamily.Monospace,
                                                                fontWeight = FontWeight.Black,
                                                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                                                            )
                                                        }
                                                    }
                                                }
                                            }
                                        }

                                        // 2.3 Dynamic Sub-Directorate + Add Button
                                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Text(
                                                    text = if (selectedProduct == ProductType.THE_PRINCIPAL_DESKTOP)
                                                        "المديرية الفرعية *"
                                                    else
                                                        "النطاق (فرعية أو الكل) *",
                                                    color = Color(0xFF94A3B8),
                                                    fontSize = 11.5.sp,
                                                    fontWeight = FontWeight.Bold
                                                )
                                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                                    Surface(
                                                        onClick = { loadSubDirectoratesFor(selectedGeneralDirectorate.code, forceRefresh = true) },
                                                        shape = RoundedCornerShape(8.dp),
                                                        color = Color(0xFF1E293B),
                                                        border = BorderStroke(1.dp, Color(0xFF334155))
                                                    ) {
                                                        Text(
                                                            text = if (isLoadingSubs) "⏳" else "🔄",
                                                            fontSize = 11.sp,
                                                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                                                        )
                                                    }
                                                    Surface(
                                                        onClick = {
                                                            newSubNameInput = ""
                                                            addSubError = null
                                                            showAddSubDialog = true
                                                        },
                                                        shape = RoundedCornerShape(8.dp),
                                                        color = Color(0xFF0284C7)
                                                    ) {
                                                        Text(
                                                            text = "+ إضافة فرعية",
                                                            color = Color.White,
                                                            fontSize = 11.sp,
                                                            fontWeight = FontWeight.Black,
                                                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                                                        )
                                                    }
                                                }
                                            }

                                            if (subsLoadError != null) {
                                                Text("⚠️ $subsLoadError", color = Color(0xFFFCA5A5), fontSize = 11.sp)
                                            } else if (!isLoadingSubs && currentDynamicSubs.isEmpty()) {
                                                Text(
                                                    text = "اضغط (+ إضافة فرعية) لإضافة أول مديرية فرعية لـ ${selectedGeneralDirectorate.shortNameAr}.",
                                                    color = Color(0xFFFDE68A),
                                                    fontSize = 11.sp
                                                )
                                            }

                                            ExposedDropdownMenuBox(
                                                expanded = isDistDropdownExpanded,
                                                onExpandedChange = { isDistDropdownExpanded = !isDistDropdownExpanded }
                                            ) {
                                                OutlinedTextField(
                                                    value = selectedDistrict?.let { "${it.nameAr} [${it.code}]" }
                                                        ?: if (isLoadingSubs) "جاري التحميل..." else "اختر المديرية الفرعية...",
                                                    onValueChange = {},
                                                    readOnly = true,
                                                    trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = isDistDropdownExpanded) },
                                                    modifier = Modifier.menuAnchor().fillMaxWidth(),
                                                    shape = RoundedCornerShape(12.dp),
                                                    colors = OutlinedTextFieldDefaults.colors(
                                                        focusedBorderColor = if (selectedDistrict == null) Color(0xFFF59E0B) else Color(0xFF10B981),
                                                        unfocusedBorderColor = if (selectedDistrict == null) Color(0xFFF59E0B) else Color(0xFF10B981),
                                                        focusedTextColor = if (selectedDistrict == null) Color(0xFFFBBF24) else Color.White,
                                                        unfocusedTextColor = if (selectedDistrict == null) Color(0xFFFBBF24) else Color.White,
                                                        focusedContainerColor = Color(0xFF070C17),
                                                        unfocusedContainerColor = Color(0xFF070C17)
                                                    )
                                                )
                                                ExposedDropdownMenu(
                                                    expanded = isDistDropdownExpanded,
                                                    onDismissRequest = { isDistDropdownExpanded = false }
                                                ) {
                                                    if (availableDistricts.isEmpty()) {
                                                        DropdownMenuItem(
                                                            text = {
                                                                Text(
                                                                    text = "+ إضافة مديرية فرعية جديدة",
                                                                    color = Color(0xFF0284C7),
                                                                    fontWeight = FontWeight.Black
                                                                )
                                                            },
                                                            onClick = {
                                                                isDistDropdownExpanded = false
                                                                newSubNameInput = ""
                                                                addSubError = null
                                                                showAddSubDialog = true
                                                            }
                                                        )
                                                    } else {
                                                        availableDistricts.forEach { dist ->
                                                            DropdownMenuItem(
                                                                text = { Text("${dist.nameAr} [${dist.code}]", fontWeight = FontWeight.Bold, fontSize = 12.5.sp) },
                                                                onClick = {
                                                                    selectedDistrict = dist
                                                                    isDistDropdownExpanded = false
                                                                    if (selectedProduct != ProductType.THE_PRINCIPAL_DESKTOP) {
                                                                        val poolTxt = if (selectedProduct == ProductType.DIRECTORATE_PRIMARY_STAFFING) "ملاك ابتدائي" else "ملاك ثانوي"
                                                                        clientName = if (dist.code == "ALL") {
                                                                            "$poolTxt — ${selectedGeneralDirectorate.nameAr}"
                                                                        } else {
                                                                            "$poolTxt — ${dist.nameAr} (${selectedGeneralDirectorate.shortNameAr})"
                                                                        }
                                                                    }
                                                                }
                                                            )
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        // STEP 3: Beneficiary + Optional Collapsible Details + Generate CTA
                        item {
                            SectionCard(
                                stepNumber = "3",
                                title = "بيانات الجهة المستفيدة والتوليد",
                                accent = Color(0xFF10B981)
                            ) {
                                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                    OutlinedTextField(
                                        value = clientName,
                                        onValueChange = { clientName = it },
                                        label = { Text("اسم المدرسة أو الجهة المستفيدة *", fontSize = 12.sp) },
                                        placeholder = { Text("مثال: ثانوية المتفوقين للبنين", color = Color(0xFF475569), fontSize = 12.sp) },
                                        singleLine = true,
                                        modifier = Modifier.fillMaxWidth(),
                                        shape = RoundedCornerShape(12.dp),
                                        colors = fieldColors
                                    )

                                    // Collapsible Optional Details (keeps screen ultra-clean!)
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clip(RoundedCornerShape(10.dp))
                                            .clickable { showOptionalDetails = !showOptionalDetails }
                                            .padding(vertical = 4.dp),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text(
                                            text = "خيارات إضافية (رقم الهاتف، الدفع، الملاحظات)",
                                            color = Color(0xFF94A3B8),
                                            fontSize = 11.5.sp,
                                            fontWeight = FontWeight.Bold
                                        )
                                        Icon(
                                            imageVector = if (showOptionalDetails) Icons.Default.ExpandLess else Icons.Default.ExpandMore,
                                            contentDescription = null,
                                            tint = Color(0xFF94A3B8),
                                            modifier = Modifier.size(18.dp)
                                        )
                                    }

                                    AnimatedVisibility(visible = showOptionalDetails) {
                                        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                            OutlinedTextField(
                                                value = clientPhone,
                                                onValueChange = { clientPhone = it },
                                                label = { Text("رقم الهاتف (للمشاركة المباشرة عبر واتساب)", fontSize = 11.5.sp) },
                                                placeholder = { Text("07XXXXXXXXX", color = Color(0xFF475569), fontSize = 12.sp) },
                                                singleLine = true,
                                                modifier = Modifier.fillMaxWidth(),
                                                shape = RoundedCornerShape(12.dp),
                                                colors = fieldColors
                                            )

                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                                            ) {
                                                paymentOptions.take(2).forEach { method ->
                                                    val isSel = selectedPayment.startsWith(method.take(6))
                                                    Surface(
                                                        onClick = { selectedPayment = method },
                                                        shape = RoundedCornerShape(10.dp),
                                                        color = if (isSel) Color(0xFF059669).copy(alpha = 0.25f) else Color(0xFF0A101E),
                                                        border = BorderStroke(1.dp, if (isSel) Color(0xFF10B981) else Color(0xFF243047)),
                                                        modifier = Modifier.weight(1f)
                                                    ) {
                                                        Text(
                                                            text = method,
                                                            color = if (isSel) Color(0xFF6EE7B7) else Color(0xFF94A3B8),
                                                            fontSize = 11.sp,
                                                            fontWeight = FontWeight.Bold,
                                                            textAlign = TextAlign.Center,
                                                            modifier = Modifier.padding(vertical = 8.dp, horizontal = 4.dp)
                                                        )
                                                    }
                                                }
                                            }

                                            OutlinedTextField(
                                                value = notes,
                                                onValueChange = { notes = it },
                                                label = { Text("ملاحظات إضافية", fontSize = 11.5.sp) },
                                                singleLine = true,
                                                modifier = Modifier.fillMaxWidth(),
                                                shape = RoundedCornerShape(12.dp),
                                                colors = fieldColors
                                            )
                                        }
                                    }

                                    Spacer(Modifier.height(2.dp))

                                    Button(
                                        onClick = {
                                            if (selectedDistrict == null) {
                                                Toast.makeText(context, "يرجى اختيار المديرية الفرعية أولاً 🏛️", Toast.LENGTH_LONG).show()
                                                return@Button
                                            }
                                            if (clientName.trim().isEmpty()) {
                                                Toast.makeText(context, "يرجى كتابة اسم المدرسة أو الجهة المستفيدة", Toast.LENGTH_SHORT).show()
                                                return@Button
                                            }
                                            val govCode = selectedGeneralDirectorate.code
                                            val distCode = selectedDistrict?.code
                                            val newKey = LicenseGeneratorEngine.generateCodeForProduct(
                                                product = selectedProduct,
                                                governorateCode = govCode,
                                                districtCode = distCode
                                            )
                                            val newRecord = IssuedLicense(
                                                licenseKey = newKey,
                                                productCode = selectedProduct.code,
                                                productName = selectedProduct.titleAr,
                                                clientName = clientName.trim(),
                                                clientPhone = clientPhone.trim(),
                                                paymentMethod = selectedPayment,
                                                notes = notes.trim(),
                                                governorateCode = govCode,
                                                governorateName = selectedGeneralDirectorate.nameAr,
                                                districtCode = distCode.orEmpty(),
                                                districtName = selectedDistrict?.nameAr.orEmpty()
                                            )
                                            storage.saveLicense(newRecord)
                                            refreshHistory()
                                            generatedLicenseDialog = newRecord
                                        },
                                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF059669)),
                                        shape = RoundedCornerShape(14.dp),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(50.dp)
                                    ) {
                                        Icon(Icons.Default.Bolt, contentDescription = null, modifier = Modifier.size(20.dp))
                                        Spacer(Modifier.width(8.dp))
                                        Text("توليد وحفظ الكود الرسمي 💎", fontSize = 14.sp, fontWeight = FontWeight.Black)
                                    }
                                }
                            }
                        }

                        item { Spacer(Modifier.height(8.dp)) }
                    }
                }

                // ==================== PAGE 2: CLEAN ISSUED LICENSES HISTORY ====================
                KeyGenPage.HISTORY -> {
                    val filteredList = remember(historyList, searchQuery, historyFilter) {
                        val q = searchQuery.trim().lowercase()
                        historyList.filter { item ->
                            val matchesFilter = when (historyFilter) {
                                HistoryFilter.ALL -> true
                                HistoryFilter.SCHOOLS -> item.licenseKey.startsWith("BOSS")
                                HistoryFilter.STAFFING -> item.licenseKey.startsWith("MLK")
                            }
                            val matchesQuery = q.isEmpty() ||
                                item.clientName.lowercase().contains(q) ||
                                item.licenseKey.lowercase().contains(q) ||
                                item.governorateName.lowercase().contains(q) ||
                                item.districtName.lowercase().contains(q) ||
                                item.clientPhone.contains(q)
                            matchesFilter && matchesQuery
                        }
                    }

                    LazyColumn(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(padding)
                            .padding(horizontal = 14.dp),
                        contentPadding = PaddingValues(vertical = 12.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        item {
                            OutlinedTextField(
                                value = searchQuery,
                                onValueChange = { searchQuery = it },
                                placeholder = { Text("ابحث باسم المدرسة، الكود، أو المحافظة...", color = Color(0xFF64748B), fontSize = 12.sp) },
                                leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, tint = Color(0xFF38BDF8)) },
                                trailingIcon = {
                                    if (searchQuery.isNotEmpty()) {
                                        IconButton(onClick = { searchQuery = "" }) {
                                            Icon(Icons.Default.Close, contentDescription = null, tint = Color(0xFF94A3B8))
                                        }
                                    }
                                },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(14.dp),
                                colors = fieldColors
                            )
                        }

                        item {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                HistoryFilter.values().forEach { filter ->
                                    val sel = historyFilter == filter
                                    Surface(
                                        onClick = { historyFilter = filter },
                                        shape = RoundedCornerShape(10.dp),
                                        color = if (sel) Color(0xFF0284C7) else Color(0xFF111C2E),
                                        border = BorderStroke(1.dp, if (sel) Color(0xFF38BDF8) else Color(0xFF1E293B)),
                                        modifier = Modifier.weight(1f)
                                    ) {
                                        Text(
                                            text = filter.label,
                                            color = if (sel) Color.White else Color(0xFF94A3B8),
                                            fontWeight = FontWeight.Bold,
                                            fontSize = 11.5.sp,
                                            textAlign = TextAlign.Center,
                                            modifier = Modifier.padding(vertical = 8.dp)
                                        )
                                    }
                                }
                            }
                        }

                        if (filteredList.isEmpty()) {
                            item {
                                Surface(
                                    shape = RoundedCornerShape(16.dp),
                                    color = Color(0xFF111C2E),
                                    border = BorderStroke(1.dp, Color(0xFF1E293B)),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Text(
                                        text = if (historyList.isEmpty()) "لم يتم إصدار أي أكواد بعد." else "لا توجد نتائج مطابقة للبحث.",
                                        color = Color(0xFF94A3B8),
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 13.sp,
                                        textAlign = TextAlign.Center,
                                        modifier = Modifier.padding(vertical = 32.dp)
                                    )
                                }
                            }
                        } else {
                            items(filteredList, key = { it.id }) { item ->
                                val isSchool = item.licenseKey.startsWith("BOSS")
                                Surface(
                                    shape = RoundedCornerShape(16.dp),
                                    color = Color(0xFF111C2E),
                                    border = BorderStroke(1.dp, Color(0xFF1F2D44)),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Column(
                                        modifier = Modifier.padding(14.dp),
                                        verticalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text(
                                                text = item.clientName,
                                                color = Color.White,
                                                fontWeight = FontWeight.Black,
                                                fontSize = 13.5.sp,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis,
                                                modifier = Modifier.weight(1f)
                                            )
                                            Spacer(Modifier.width(8.dp))
                                            Surface(
                                                color = if (isSchool) Color(0xFF1D4ED8).copy(alpha = 0.25f) else Color(0xFFD97706).copy(alpha = 0.25f),
                                                shape = RoundedCornerShape(8.dp)
                                            ) {
                                                Text(
                                                    text = if (isSchool) "🏛️ مدرسة" else "📊 ملاك",
                                                    color = if (isSchool) Color(0xFF93C5FD) else Color(0xFFFDE68A),
                                                    fontSize = 10.5.sp,
                                                    fontWeight = FontWeight.Black,
                                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                                                )
                                            }
                                        }

                                        if (item.governorateName.isNotBlank()) {
                                            Text(
                                                text = "🏛️ ${item.governorateName}${if (item.districtName.isNotBlank()) " — ${item.districtName}" else ""}",
                                                color = Color(0xFF7DD3FC),
                                                fontSize = 11.sp,
                                                fontWeight = FontWeight.Bold
                                            )
                                        }

                                        Box(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clip(RoundedCornerShape(10.dp))
                                                .background(Color(0xFF070C17))
                                                .border(1.dp, Color(0xFF243047), RoundedCornerShape(10.dp))
                                                .padding(vertical = 8.dp, horizontal = 10.dp),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            Text(
                                                text = item.licenseKey,
                                                color = Color(0xFFFDE047),
                                                fontFamily = FontFamily.Monospace,
                                                fontWeight = FontWeight.Black,
                                                fontSize = 13.sp,
                                                letterSpacing = 1.sp
                                            )
                                        }

                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text(
                                                text = item.formattedDate,
                                                color = Color(0xFF64748B),
                                                fontSize = 10.5.sp
                                            )
                                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                                Surface(
                                                    onClick = { openWhatsApp(item) },
                                                    shape = RoundedCornerShape(8.dp),
                                                    color = Color(0xFF25D366).copy(alpha = 0.2f)
                                                ) {
                                                    Icon(
                                                        Icons.AutoMirrored.Filled.Send,
                                                        contentDescription = "واتساب",
                                                        tint = Color(0xFF4ADE80),
                                                        modifier = Modifier.padding(6.dp).size(16.dp)
                                                    )
                                                }
                                                Surface(
                                                    onClick = {
                                                        clipboardManager.setText(AnnotatedString(item.licenseKey))
                                                        Toast.makeText(context, "تم نسخ الكود ✓", Toast.LENGTH_SHORT).show()
                                                    },
                                                    shape = RoundedCornerShape(8.dp),
                                                    color = Color(0xFF38BDF8).copy(alpha = 0.2f)
                                                ) {
                                                    Icon(
                                                        Icons.Default.ContentCopy,
                                                        contentDescription = "نسخ",
                                                        tint = Color(0xFF7DD3FC),
                                                        modifier = Modifier.padding(6.dp).size(16.dp)
                                                    )
                                                }
                                                Surface(
                                                    onClick = { pendingDeleteLicense = item },
                                                    shape = RoundedCornerShape(8.dp),
                                                    color = Color(0xFFEF4444).copy(alpha = 0.18f)
                                                ) {
                                                    Icon(
                                                        Icons.Default.Delete,
                                                        contentDescription = "حذف",
                                                        tint = Color(0xFFF87171),
                                                        modifier = Modifier.padding(6.dp).size(16.dp)
                                                    )
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                // ==================== PAGE 3: DEDICATED CLOUD SCHOOLS CONTROL ====================
                KeyGenPage.CLOUD -> {
                    LazyColumn(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(padding)
                            .padding(horizontal = 14.dp),
                        contentPadding = PaddingValues(vertical = 12.dp)
                    ) {
                        item {
                            CloudControlSection()
                        }
                    }
                }
            }
        }

        // ==================== GENERATED KEY RESULT POPUP DIALOG ====================
        generatedLicenseDialog?.let { lic ->
            AlertDialog(
                onDismissRequest = { generatedLicenseDialog = null },
                containerColor = Color(0xFF0F172A),
                titleContentColor = Color.White,
                title = {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("✅ تم إصدار الكود الرسمي", fontWeight = FontWeight.Black, fontSize = 16.sp, color = Color(0xFF34D399))
                    }
                },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text(lic.clientName, color = Color.White, fontWeight = FontWeight.Black, fontSize = 14.sp)
                        if (lic.governorateName.isNotBlank()) {
                            Surface(
                                color = Color(0xFF0EA5E9).copy(alpha = 0.16f),
                                shape = RoundedCornerShape(10.dp),
                                border = BorderStroke(1.dp, Color(0xFF38BDF8).copy(alpha = 0.4f))
                            ) {
                                Text(
                                    text = "🏛️ ${lic.governorateName}${if (lic.districtName.isNotBlank()) " — ${lic.districtName}" else ""}",
                                    color = Color(0xFF7DD3FC),
                                    fontSize = 11.5.sp,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)
                                )
                            }
                        }
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(Color(0xFF030712))
                                .border(1.5.dp, Color(0xFFF59E0B), RoundedCornerShape(12.dp))
                                .padding(vertical = 14.dp, horizontal = 8.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = lic.licenseKey,
                                color = Color(0xFFFDE047),
                                fontFamily = FontFamily.Monospace,
                                fontWeight = FontWeight.Black,
                                fontSize = 15.sp,
                                textAlign = TextAlign.Center
                            )
                        }

                        Button(
                            onClick = { openWhatsApp(lic) },
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF25D366)),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Icon(Icons.AutoMirrored.Filled.Send, contentDescription = null, tint = Color(0xFF052E16), modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("إرسال عبر واتساب 💬", color = Color(0xFF052E16), fontWeight = FontWeight.Black)
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            OutlinedButton(
                                onClick = {
                                    clipboardManager.setText(AnnotatedString(lic.licenseKey))
                                    Toast.makeText(context, "تم نسخ الكود ✓", Toast.LENGTH_SHORT).show()
                                },
                                shape = RoundedCornerShape(10.dp),
                                border = BorderStroke(1.dp, Color(0xFF38BDF8)),
                                modifier = Modifier.weight(1f)
                            ) {
                                Text("نسخ الكود", color = Color(0xFF7DD3FC), fontWeight = FontWeight.Bold, fontSize = 12.sp)
                            }
                            OutlinedButton(
                                onClick = { shareGeneric(buildShareMessage(lic)) },
                                shape = RoundedCornerShape(10.dp),
                                border = BorderStroke(1.dp, Color(0xFF94A3B8)),
                                modifier = Modifier.weight(1f)
                            ) {
                                Text("مشاركة", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                            }
                        }
                    }
                },
                confirmButton = {
                    TextButton(onClick = { generatedLicenseDialog = null }) {
                        Text("إغلاق", color = Color(0xFF94A3B8), fontWeight = FontWeight.Bold)
                    }
                }
            )
        }

        // ==================== DELETE CONFIRM DIALOG ====================
        pendingDeleteLicense?.let { target ->
            AlertDialog(
                onDismissRequest = { pendingDeleteLicense = null },
                containerColor = Color(0xFF0F172A),
                titleContentColor = Color.White,
                textContentColor = Color(0xFFCBD5E1),
                title = { Text("حذف السجل", fontWeight = FontWeight.Black) },
                text = { Text("هل تريد حذف سجل (${target.clientName}) من السجل المحلي؟") },
                confirmButton = {
                    Button(
                        onClick = {
                            storage.deleteLicense(target.id)
                            refreshHistory()
                            pendingDeleteLicense = null
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFDC2626))
                    ) {
                        Text("حذف", fontWeight = FontWeight.Bold)
                    }
                },
                dismissButton = {
                    TextButton(onClick = { pendingDeleteLicense = null }) {
                        Text("إلغاء", color = Color(0xFF94A3B8))
                    }
                }
            )
        }

        // ==================== ADD DYNAMIC SUB-DIRECTORATE DIALOG ====================
        if (showAddSubDialog && selectedGeneralDirectorate.code != "IQ") {
            AlertDialog(
                onDismissRequest = { if (!isCreatingSub) showAddSubDialog = false },
                containerColor = Color(0xFF0F172A),
                titleContentColor = Color.White,
                textContentColor = Color(0xFFE2E8F0),
                title = {
                    Text("➕ إضافة مديرية فرعية جديدة", fontWeight = FontWeight.Black, fontSize = 15.sp)
                },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = Color(0xFF1E293B),
                            border = BorderStroke(1.dp, Color(0xFF334155))
                        ) {
                            Text(
                                text = "تابعة إلى: ${selectedGeneralDirectorate.nameAr} [${selectedGeneralDirectorate.code}]",
                                color = Color(0xFF7DD3FC),
                                fontSize = 11.5.sp,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp)
                            )
                        }
                        OutlinedTextField(
                            value = newSubNameInput,
                            onValueChange = {
                                newSubNameInput = it
                                addSubError = null
                            },
                            label = { Text("اسم المديرية الفرعية / القسم التربوي", fontSize = 11.5.sp) },
                            placeholder = { Text("مثال: مديرية تربية الخالص...", color = Color(0xFF64748B), fontSize = 11.5.sp) },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(10.dp),
                            colors = fieldColors
                        )
                        Text(
                            text = "سيمنح النظام رمزاً قياسياً فريداً (D01, D02...) تلقائياً في السحابة ويمنع التكرار الإملائي.",
                            color = Color(0xFF94A3B8),
                            fontSize = 10.5.sp
                        )
                        if (addSubError != null) {
                            Text("⚠️ $addSubError", color = Color(0xFFFCA5A5), fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                },
                confirmButton = {
                    Button(
                        enabled = !isCreatingSub && newSubNameInput.trim().length >= 2,
                        onClick = {
                            val gdCode = selectedGeneralDirectorate.code
                            val subName = newSubNameInput.trim()
                            coroutineScope.launch {
                                isCreatingSub = true
                                addSubError = null
                                val res = CloudSchoolControlClient.createSubDirectorate(gdCode, subName)
                                isCreatingSub = false
                                res.onSuccess { created ->
                                    val updatedList = (dynamicSubsByGd[gdCode].orEmpty().filterNot { it.code == created.code } + created)
                                    dynamicSubsByGd[gdCode] = updatedList
                                    selectedDistrict = created
                                    showAddSubDialog = false
                                    subsLoadError = null
                                    Toast.makeText(
                                        context,
                                        "تم تسجيل (${created.nameAr}) بالرمز [${created.code}] ✓",
                                        Toast.LENGTH_LONG
                                    ).show()
                                }.onFailure { err ->
                                    addSubError = err.message ?: "تعذر حفظ المديرية الفرعية"
                                }
                            }
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF0284C7)),
                        shape = RoundedCornerShape(10.dp)
                    ) {
                        Text(if (isCreatingSub) "جاري الحفظ..." else "حفظ في السحابة ✓", fontWeight = FontWeight.Black)
                    }
                },
                dismissButton = {
                    TextButton(enabled = !isCreatingSub, onClick = { showAddSubDialog = false }) {
                        Text("إلغاء", color = Color(0xFF94A3B8), fontWeight = FontWeight.Bold)
                    }
                }
            )
        }
    }
}

@Composable
private fun SectionCard(
    stepNumber: String,
    title: String,
    accent: Color,
    content: @Composable () -> Unit
) {
    Surface(
        shape = RoundedCornerShape(20.dp),
        color = Color(0xFF111C2E),
        border = BorderStroke(1.dp, Color(0xFF1F2D44)),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Surface(
                    shape = CircleShape,
                    color = accent.copy(alpha = 0.2f),
                    border = BorderStroke(1.dp, accent),
                    modifier = Modifier.size(24.dp)
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Text(
                            text = stepNumber,
                            color = accent,
                            fontWeight = FontWeight.Black,
                            fontSize = 12.sp
                        )
                    }
                }
                Spacer(Modifier.width(8.dp))
                Text(
                    text = title,
                    color = Color.White,
                    fontWeight = FontWeight.Black,
                    fontSize = 13.5.sp
                )
            }
            content()
        }
    }
}
