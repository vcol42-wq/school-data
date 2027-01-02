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
import androidx.compose.foundation.lazy.itemsIndexed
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

private enum class KeyGenPage(val label: String, val iconEmoji: String) {
    GENERATE("إصدار كود", "🔑"),
    HISTORY("السجل", "📋"),
    CLOUD("السحابة", "☁️")
}

private enum class HistoryFilter(val label: String) {
    ALL("الكل"),
    SCHOOLS("المدارس"),
    STAFFING("الملاك"),
    INDEPENDENT("المستقلون")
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
    var selectedPayment by remember { mutableStateOf("زين كاش (ZainCash)") }
    var notes by remember { mutableStateOf("") }
    var showOptionalDetails by remember { mutableStateOf(false) }

    // Generated Result Modal + History State
    var generatedLicenseDialog by remember { mutableStateOf<IssuedLicense?>(null) }
    var pendingDeleteLicense by remember { mutableStateOf<IssuedLicense?>(null) }
    var historyList by remember { mutableStateOf(storage.getAllLicenses()) }
    var searchQuery by remember { mutableStateOf("") }
    var historyFilter by remember { mutableStateOf(HistoryFilter.ALL) }

    val paymentOptions = listOf(
        "زين كاش (ZainCash)",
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
        val gov = lic.governorateName.orEmpty()
        val dist = lic.districtName.orEmpty()
        val orgScopeLine = when {
            gov.isNotBlank() && dist.isNotBlank() -> "\n🏛️ النطاق الإداري المختوم: $gov — $dist"
            gov.isNotBlank() -> "\n🏛️ النطاق الإداري المختوم: $gov"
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
            val phone = lic.clientPhone.orEmpty().trim().replace(Regex("[^0-9]"), "")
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
        unfocusedBorderColor = Color(0xFF2B3952),
        focusedTextColor = Color.White,
        unfocusedTextColor = Color.White,
        focusedContainerColor = Color(0xFF0A101D),
        unfocusedContainerColor = Color(0xFF0A101D)
    )

    val filteredHistory = remember(historyList, searchQuery, historyFilter) {
        val q = searchQuery.trim().lowercase()
        historyList.filter { item ->
            val key = item.licenseKey.orEmpty()
            val matchesFilter = when (historyFilter) {
                HistoryFilter.ALL -> true
                HistoryFilter.SCHOOLS -> key.startsWith("BOSS-L1", ignoreCase = true)
                HistoryFilter.STAFFING -> key.startsWith("MLK", ignoreCase = true)
                HistoryFilter.INDEPENDENT -> key.startsWith("BOSS-IND", ignoreCase = true) ||
                    key.startsWith("TCH-IND", ignoreCase = true) ||
                    key.startsWith("STD-IND", ignoreCase = true)
            }
            val matchesQuery = q.isEmpty() ||
                item.clientName.orEmpty().lowercase().contains(q) ||
                key.lowercase().contains(q) ||
                item.governorateName.orEmpty().lowercase().contains(q) ||
                item.districtName.orEmpty().lowercase().contains(q) ||
                item.clientPhone.orEmpty().contains(q)
            matchesFilter && matchesQuery
        }
    }

    // 100% Full-Screen Scrollable Layout — ZERO fixed/sticky top or bottom bars covering the screen!
    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(Color(0xFF070C16))
                .systemBarsPadding()
        ) {
            LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(horizontal = 16.dp),
                contentPadding = PaddingValues(top = 12.dp, bottom = 28.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                // ==================== SCROLLABLE SLIM HEADER (Never Fixed!) ====================
                item {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Box(
                                modifier = Modifier
                                    .size(36.dp)
                                    .clip(CircleShape)
                                    .background(Color(0x28F59E0B))
                                    .border(1.dp, Color(0x88F59E0B), CircleShape),
                                contentAlignment = Alignment.Center
                            ) {
                                Text("👑", fontSize = 17.sp)
                            }
                            Spacer(Modifier.width(10.dp))
                            Column {
                                Text(
                                    text = "مولّد الأكواد الرسمي",
                                    color = Color.White,
                                    fontWeight = FontWeight.Black,
                                    fontSize = 16.sp
                                )
                                Text(
                                    text = "The Principal Master KeyGen",
                                    color = Color(0xFF64748B),
                                    fontSize = 10.5.sp,
                                    fontWeight = FontWeight.SemiBold
                                )
                            }
                        }

                        Surface(
                            color = Color(0x1E10B981),
                            shape = RoundedCornerShape(10.dp),
                            border = BorderStroke(1.dp, Color(0x5510B981))
                        ) {
                            Text(
                                text = "محمي 🔒",
                                color = Color(0xFF34D399),
                                fontSize = 10.5.sp,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 9.dp, vertical = 4.dp)
                            )
                        }
                    }
                }

                // ==================== SCROLLABLE 3-PAGE SEGMENTED SWITCHER (Never Fixed!) ====================
                item {
                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = Color(0xFF101829),
                        border = BorderStroke(1.dp, Color(0xFF1E2B42)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(4.dp),
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            KeyGenPage.values().forEach { page ->
                                val selected = currentPage == page
                                val labelText = if (page == KeyGenPage.HISTORY && historyList.isNotEmpty()) {
                                    "${page.iconEmoji} ${page.label} (${historyList.size})"
                                } else {
                                    "${page.iconEmoji} ${page.label}"
                                }
                                Surface(
                                    onClick = {
                                        if (page == KeyGenPage.HISTORY) refreshHistory()
                                        currentPage = page
                                    },
                                    shape = RoundedCornerShape(12.dp),
                                    color = if (selected) Color(0xFFF59E0B) else Color.Transparent,
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Text(
                                        text = labelText,
                                        color = if (selected) Color(0xFF0F172A) else Color(0xFFCBD5E1),
                                        fontWeight = FontWeight.Black,
                                        fontSize = 12.sp,
                                        textAlign = TextAlign.Center,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        modifier = Modifier.padding(vertical = 10.dp, horizontal = 4.dp)
                                    )
                                }
                            }
                        }
                    }
                }

                // ==================== PAGE 1: CLEAN SINGLE-FLOW GENERATOR ====================
                if (currentPage == KeyGenPage.GENERATE) {
                    val needsFullHierarchy = selectedProduct == ProductType.THE_PRINCIPAL_DESKTOP ||
                        selectedProduct == ProductType.DIRECTORATE_PRIMARY_STAFFING ||
                        selectedProduct == ProductType.DIRECTORATE_SECONDARY_STAFFING
                    val needsGovOnly = selectedProduct == ProductType.INDEPENDENT_SCHOOL

                    // Clean 2-Row Type Selector (Row 1: Government & Staffing | Row 2: Cloud Independent)
                    item {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            val row1 = listOf(
                                Triple(ProductType.THE_PRINCIPAL_DESKTOP, "🏛️ حكومية", Color(0xFF2563EB)),
                                Triple(ProductType.DIRECTORATE_PRIMARY_STAFFING, "📘 ملاك ابتدائي", Color(0xFFD97706)),
                                Triple(ProductType.DIRECTORATE_SECONDARY_STAFFING, "🎓 ملاك ثانوي", Color(0xFF7C3AED))
                            )
                            val row2 = listOf(
                                Triple(ProductType.INDEPENDENT_SCHOOL, "🏫 أهلية/مستقلة", Color(0xFF0891B2)),
                                Triple(ProductType.INDEPENDENT_TEACHER_CLOUD, "👨‍🏫 أستاذ مستقل", Color(0xFF059669)),
                                Triple(ProductType.INDEPENDENT_STUDENT_CLOUD, "🎓 طالب مستقل", Color(0xFFDB2777))
                            )

                            listOf(row1, row2).forEach { rowItems ->
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    rowItems.forEach { (prod, label, accent) ->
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
                                            color = if (isSel) accent.copy(alpha = 0.24f) else Color(0xFF101829),
                                            border = BorderStroke(
                                                if (isSel) 1.8.dp else 1.dp,
                                                if (isSel) accent else Color(0xFF1E2B42)
                                            ),
                                            modifier = Modifier.weight(1f)
                                        ) {
                                            Column(
                                                horizontalAlignment = Alignment.CenterHorizontally,
                                                modifier = Modifier.padding(vertical = 10.dp, horizontal = 3.dp)
                                            ) {
                                                Text(
                                                    text = label,
                                                    color = Color.White,
                                                    fontWeight = FontWeight.Black,
                                                    fontSize = 11.5.sp,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                                Spacer(Modifier.height(2.dp))
                                                Text(
                                                    text = "${prod.code}-${prod.defaultTier}",
                                                    color = if (isSel) Color(0xFFFDE68A) else Color(0xFF64748B),
                                                    fontSize = 9.5.sp,
                                                    fontFamily = FontFamily.Monospace,
                                                    fontWeight = FontWeight.Bold
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // Unified Clean Form Card (Adaptive Hierarchy + Beneficiary + Generate Button)
                    item {
                        Surface(
                            shape = RoundedCornerShape(20.dp),
                            color = Color(0xFF101829),
                            border = BorderStroke(1.dp, Color(0xFF1E2B42)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(16.dp),
                                verticalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                if (!needsFullHierarchy && !needsGovOnly) {
                                    Surface(
                                        shape = RoundedCornerShape(12.dp),
                                        color = Color(0x1E10B981),
                                        border = BorderStroke(1.dp, Color(0x5510B981)),
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Text(
                                            text = if (selectedProduct == ProductType.INDEPENDENT_TEACHER_CLOUD)
                                                "👨‍🏫 كود أستاذ مستقل سحابي — يعمل على سطح المكتب والأندرويد مع مزامنة سحابية خاصة ومعزولة دون الحاجة لمدرسة."
                                            else
                                                "🎓 كود طالب مستقل سحابي — يفتح مساحة المذاكرة والجدول والشيتات والتذكير مع مزامنة سحابية بين الحاسوب والهاتف.",
                                            color = Color(0xFFA7F3D0),
                                            fontSize = 11.5.sp,
                                            fontWeight = FontWeight.Bold,
                                            modifier = Modifier.padding(10.dp)
                                        )
                                    }
                                }

                                // 1. Province (for Government, Staffing, and Independent School)
                                if (needsFullHierarchy || needsGovOnly) {
                                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                        FieldLabel(if (needsGovOnly) "المحافظة (للمدرسة الأهلية / المستقلة)" else "المحافظة")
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
                                }

                                // 2. General Directorate
                                if ((needsFullHierarchy || needsGovOnly) && selectedGeneralDirectorate.code != "IQ") {
                                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                        FieldLabel("المديرية العامة للتربية")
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
                                                color = Color(0xFF0A101D),
                                                border = BorderStroke(1.dp, Color(0xFF1E3A8A)),
                                                modifier = Modifier.fillMaxWidth()
                                            ) {
                                                Row(
                                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 12.dp),
                                                    horizontalArrangement = Arrangement.SpaceBetween,
                                                    verticalAlignment = Alignment.CenterVertically
                                                ) {
                                                    Text(
                                                        text = selectedGeneralDirectorate.nameAr,
                                                        color = Color(0xFF93C5FD),
                                                        fontSize = 12.5.sp,
                                                        fontWeight = FontWeight.Bold
                                                    )
                                                    Text(
                                                        text = selectedGeneralDirectorate.code,
                                                        color = Color(0xFF38BDF8),
                                                        fontSize = 11.sp,
                                                        fontFamily = FontFamily.Monospace,
                                                        fontWeight = FontWeight.Black
                                                    )
                                                }
                                            }
                                        }
                                    }

                                    // 3. Dynamic Sub-Directorate (ONLY for Government Schools & Government Staffing)
                                    if (needsFullHierarchy) {
                                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            FieldLabel(
                                                if (selectedProduct == ProductType.THE_PRINCIPAL_DESKTOP)
                                                    "المديرية الفرعية"
                                                else
                                                    "النطاق (فرعية أو الكل)"
                                            )
                                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                                Surface(
                                                    onClick = { loadSubDirectoratesFor(selectedGeneralDirectorate.code, forceRefresh = true) },
                                                    shape = RoundedCornerShape(8.dp),
                                                    color = Color(0xFF172338),
                                                    border = BorderStroke(1.dp, Color(0xFF2B3952))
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
                                                text = "اضغط (+ إضافة فرعية) لتسجيل أول مديرية فرعية لـ ${selectedGeneralDirectorate.shortNameAr}.",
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
                                                    focusedContainerColor = Color(0xFF0A101D),
                                                    unfocusedContainerColor = Color(0xFF0A101D)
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

                                HorizontalDivider(color = Color(0xFF1E2B42))

                                // 4. Beneficiary Name
                                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    FieldLabel(
                                        when (selectedProduct) {
                                            ProductType.INDEPENDENT_TEACHER_CLOUD -> "اسم الأستاذ المستقل"
                                            ProductType.INDEPENDENT_STUDENT_CLOUD -> "اسم الطالب المستقل"
                                            ProductType.INDEPENDENT_SCHOOL -> "اسم المدرسة الأهلية / المستقلة"
                                            else -> "اسم المدرسة أو الجهة المستفيدة"
                                        }
                                    )
                                    OutlinedTextField(
                                        value = clientName,
                                        onValueChange = { clientName = it },
                                        placeholder = {
                                            Text(
                                                text = when (selectedProduct) {
                                                    ProductType.INDEPENDENT_TEACHER_CLOUD -> "مثال: أ. محمد علي"
                                                    ProductType.INDEPENDENT_STUDENT_CLOUD -> "مثال: مصطفى أحمد"
                                                    ProductType.INDEPENDENT_SCHOOL -> "مثال: ثانوية النخبة الأهلية"
                                                    else -> "مثال: ثانوية المتفوقين للبنين"
                                                },
                                                color = Color(0xFF475569),
                                                fontSize = 12.sp
                                            )
                                        },
                                        singleLine = true,
                                        modifier = Modifier.fillMaxWidth(),
                                        shape = RoundedCornerShape(12.dp),
                                        colors = fieldColors
                                    )
                                }

                                // Collapsible Optional Details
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
                                        text = "تفاصيل إضافية (الهاتف • الدفع • ملاحظات)",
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
                                            label = { Text("رقم الهاتف (لواتساب)", fontSize = 11.5.sp) },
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
                                                val isSel = selectedPayment == method
                                                Surface(
                                                    onClick = { selectedPayment = method },
                                                    shape = RoundedCornerShape(10.dp),
                                                    color = if (isSel) Color(0xFF059669).copy(alpha = 0.25f) else Color(0xFF0A101D),
                                                    border = BorderStroke(1.dp, if (isSel) Color(0xFF10B981) else Color(0xFF2B3952)),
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

                                // Generate Button
                                Button(
                                    onClick = {
                                        if (needsFullHierarchy && selectedDistrict == null) {
                                            Toast.makeText(context, "يرجى اختيار المديرية الفرعية أولاً", Toast.LENGTH_LONG).show()
                                            return@Button
                                        }
                                        if (clientName.trim().isEmpty()) {
                                            Toast.makeText(context, "يرجى كتابة اسم المستفيد أو المدرسة", Toast.LENGTH_SHORT).show()
                                            return@Button
                                        }
                                        val govCode = if (needsFullHierarchy || needsGovOnly) selectedGeneralDirectorate.code else ""
                                        val distCode = when {
                                            needsFullHierarchy -> selectedDistrict?.code.orEmpty()
                                            needsGovOnly -> "IND"
                                            else -> ""
                                        }
                                        val newKey = LicenseGeneratorEngine.generateCodeForProduct(
                                            product = selectedProduct,
                                            governorateCode = govCode.ifBlank { null },
                                            districtCode = distCode.ifBlank { null }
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
                                            governorateName = if (needsFullHierarchy || needsGovOnly) selectedGeneralDirectorate.nameAr else "",
                                            districtCode = distCode,
                                            districtName = when {
                                                needsFullHierarchy -> selectedDistrict?.nameAr.orEmpty()
                                                needsGovOnly -> "مدرسة أهلية / مستقلة"
                                                selectedProduct == ProductType.INDEPENDENT_TEACHER_CLOUD -> "أستاذ مستقل سحابي"
                                                selectedProduct == ProductType.INDEPENDENT_STUDENT_CLOUD -> "طالب مستقل سحابي"
                                                else -> ""
                                            }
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
                }

                // ==================== PAGE 2: CRASH-FREE CLEAN HISTORY ====================
                if (currentPage == KeyGenPage.HISTORY) {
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
                                    color = if (sel) Color(0xFF0284C7) else Color(0xFF101829),
                                    border = BorderStroke(1.dp, if (sel) Color(0xFF38BDF8) else Color(0xFF1E2B42)),
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Text(
                                        text = filter.label,
                                        color = if (sel) Color.White else Color(0xFF94A3B8),
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 12.sp,
                                        textAlign = TextAlign.Center,
                                        modifier = Modifier.padding(vertical = 8.dp)
                                    )
                                }
                            }
                        }
                    }

                    if (filteredHistory.isEmpty()) {
                        item {
                            Surface(
                                shape = RoundedCornerShape(16.dp),
                                color = Color(0xFF101829),
                                border = BorderStroke(1.dp, Color(0xFF1E2B42)),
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
                        itemsIndexed(filteredHistory, key = { idx, it -> "${it.id}_$idx" }) { _, item ->
                            val keyStr = item.licenseKey.orEmpty()
                            val isSchool = keyStr.startsWith("BOSS", ignoreCase = true)
                            val govStr = item.governorateName.orEmpty()
                            val distStr = item.districtName.orEmpty()

                            Surface(
                                shape = RoundedCornerShape(16.dp),
                                color = Color(0xFF101829),
                                border = BorderStroke(1.dp, Color(0xFF1E2B42)),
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
                                            text = item.clientName.orEmpty().ifBlank { "جهة غير مسماة" },
                                            color = Color.White,
                                            fontWeight = FontWeight.Black,
                                            fontSize = 13.5.sp,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                            modifier = Modifier.weight(1f)
                                        )
                                        Spacer(Modifier.width(8.dp))
                                        val badgePair = when {
                                            keyStr.startsWith("BOSS-IND", ignoreCase = true) -> "🏫 أهلية/مستقلة" to (Color(0x330891B2) to Color(0xFF67E8F9))
                                            keyStr.startsWith("TCH-IND", ignoreCase = true) -> "👨‍🏫 أستاذ مستقل" to (Color(0x33059669) to Color(0xFF6EE7B7))
                                            keyStr.startsWith("STD-IND", ignoreCase = true) -> "🎓 طالب مستقل" to (Color(0x33DB2777) to Color(0xFFF9A8D4))
                                            isSchool -> "🏛️ مدرسة" to (Color(0x331D4ED8) to Color(0xFF93C5FD))
                                            else -> "📊 ملاك" to (Color(0x33D97706) to Color(0xFFFDE68A))
                                        }
                                        Surface(
                                            color = badgePair.second.first,
                                            shape = RoundedCornerShape(8.dp)
                                        ) {
                                            Text(
                                                text = badgePair.first,
                                                color = badgePair.second.second,
                                                fontSize = 10.5.sp,
                                                fontWeight = FontWeight.Black,
                                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                                            )
                                        }
                                    }

                                    if (govStr.isNotBlank()) {
                                        Text(
                                            text = "🏛️ $govStr${if (distStr.isNotBlank()) " — $distStr" else ""}",
                                            color = Color(0xFF7DD3FC),
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }

                                    Box(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clip(RoundedCornerShape(10.dp))
                                            .background(Color(0xFF070C16))
                                            .border(1.dp, Color(0xFF243047), RoundedCornerShape(10.dp))
                                            .padding(vertical = 8.dp, horizontal = 10.dp),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Text(
                                            text = keyStr,
                                            color = Color(0xFFFDE047),
                                            fontFamily = FontFamily.Monospace,
                                            fontWeight = FontWeight.Black,
                                            fontSize = 13.sp,
                                            letterSpacing = 0.8.sp
                                        )
                                    }

                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text(
                                            text = item.formattedDate.orEmpty(),
                                            color = Color(0xFF64748B),
                                            fontSize = 10.5.sp
                                        )
                                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            Surface(
                                                onClick = { openWhatsApp(item) },
                                                shape = RoundedCornerShape(8.dp),
                                                color = Color(0x2825D366)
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
                                                    clipboardManager.setText(AnnotatedString(keyStr))
                                                    Toast.makeText(context, "تم نسخ الكود ✓", Toast.LENGTH_SHORT).show()
                                                },
                                                shape = RoundedCornerShape(8.dp),
                                                color = Color(0x2838BDF8)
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
                                                color = Color(0x28EF4444)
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

                // ==================== PAGE 3: FULL-SCREEN CLOUD CONTROL ====================
                if (currentPage == KeyGenPage.CLOUD) {
                    item {
                        CloudControlSection()
                    }
                }
            }
        }

        // ==================== GENERATED KEY POPUP ====================
        generatedLicenseDialog?.let { lic ->
            val govStr = lic.governorateName.orEmpty()
            val distStr = lic.districtName.orEmpty()
            AlertDialog(
                onDismissRequest = { generatedLicenseDialog = null },
                containerColor = Color(0xFF0F172A),
                titleContentColor = Color.White,
                title = {
                    Text("✅ تم إصدار الكود الرسمي", fontWeight = FontWeight.Black, fontSize = 16.sp, color = Color(0xFF34D399))
                },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text(lic.clientName, color = Color.White, fontWeight = FontWeight.Black, fontSize = 14.sp)
                        if (govStr.isNotBlank()) {
                            Surface(
                                color = Color(0x280EA5E9),
                                shape = RoundedCornerShape(10.dp),
                                border = BorderStroke(1.dp, Color(0x6638BDF8))
                            ) {
                                Text(
                                    text = "🏛️ $govStr${if (distStr.isNotBlank()) " — $distStr" else ""}",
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
private fun FieldLabel(text: String) {
    Text(
        text = text,
        color = Color(0xFF94A3B8),
        fontSize = 11.5.sp,
        fontWeight = FontWeight.Bold
    )
}
