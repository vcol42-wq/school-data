package com.theprincipal.keygen.ui

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.animation.*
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
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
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

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun KeyGenApp() {
    val context = LocalContext.current
    val clipboardManager = LocalClipboardManager.current
    val storage = remember { LicenseStorage(context) }
    val coroutineScope = rememberCoroutineScope()

    var selectedProduct by remember { mutableStateOf(ProductType.THE_PRINCIPAL_DESKTOP) }
    var isProductDropdownExpanded by remember { mutableStateOf(false) }

    // Mandatory Provider-Stamped 3-Tier Organizational Hierarchy:
    // 1) Fixed Province (18) -> 2) Fixed General Directorate (23) -> 3) Dynamic Sub-Directorate (Supabase `org_units`)
    var selectedProvince by remember { mutableStateOf<OrgProvinceOption>(OrgHierarchyRegistry.PROVINCES.first()) }
    var selectedGeneralDirectorate by remember {
        mutableStateOf<OrgGeneralDirectorateOption>(OrgHierarchyRegistry.PROVINCES.first().generalDirectorates.first())
    }
    var selectedDistrict by remember { mutableStateOf<OrgDistrictOption?>(null) }

    var isProvinceDropdownExpanded by remember { mutableStateOf(false) }
    var isGdDropdownExpanded by remember { mutableStateOf(false) }
    var isDistDropdownExpanded by remember { mutableStateOf(false) }

    // Live dynamic sub-directorates cache by General Directorate code (e.g. "DYL" -> [D01, D02...])
    val dynamicSubsByGd = remember { mutableStateMapOf<String, List<OrgDistrictOption>>() }
    var isLoadingSubs by remember { mutableStateOf(false) }
    var subsLoadError by remember { mutableStateOf<String?>(null) }

    // Dialog to create a new Sub-Directorate dynamically in Supabase
    var showAddSubDialog by remember { mutableStateOf(false) }
    var newSubNameInput by remember { mutableStateOf("") }
    var isCreatingSub by remember { mutableStateOf(false) }
    var addSubError by remember { mutableStateOf<String?>(null) }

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

    var clientName by remember { mutableStateOf("") }
    var clientPhone by remember { mutableStateOf("") }
    var selectedPayment by remember { mutableStateOf("زين كاش (ZainCash)") }
    var notes by remember { mutableStateOf("") }

    var generatedLicense by remember { mutableStateOf<IssuedLicense?>(null) }
    var historyList by remember { mutableStateOf(storage.getAllLicenses()) }
    var searchQuery by remember { mutableStateOf("") }
    var activeTab by remember { mutableStateOf(0) } // 0 = Key Generator, 1 = Cloud Schools Control

    val paymentOptions = listOf(
        "زين كاش (ZainCash) 🇮🇶",
        "كي كارد / مصرف الرافدين",
        "حوالة نقدية مباشرة",
        "ترخيص رسمي معتمد"
    )

    fun refreshHistory() {
        historyList = storage.getAllLicenses()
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
تم بنجاح إصدار وتوثيق الكود / الترخيص الرسمي الخاص بكم: ${lic.productName}.$orgScopeLine

🔑 الرمز المعتمد والمختوم رسمياً:
${lic.licenseKey}

💻 رابط تنزيل برنامج الإدارة المدرسية من متجر مايكروسوفت (Windows 10/11):
https://apps.microsoft.com/detail/9P0SWQHDT4H5

📢 قناة المنظومة الرسمية على واتساب:
https://whatsapp.com/channel/0029Vb9C7bs0QeaggKCbuI0J

✉️ البريد الإلكتروني المعتمد للدعم الفني:
vcol42@gmail.com

نتمنى لكم دوام التوفيق والتميز الإداري!
        """.trimIndent()
    }

    fun openWhatsApp(lic: IssuedLicense) {
        try {
            val message = buildShareMessage(lic)
            val encoded = URLEncoder.encode(message, "UTF-8")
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
        } catch (e: Exception) {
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
            val shareIntent = Intent.createChooser(sendIntent, "مشاركة ترخيص المنظومة")
            shareIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(shareIntent)
        } catch (e: Exception) {
            Toast.makeText(context, "تعذر فتح قائمة المشاركة", Toast.LENGTH_SHORT).show()
        }
    }

    Scaffold(
        containerColor = Color(0xFF0B0F19)
    ) { padding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(horizontal = 16.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            // Header Card
            item {
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(24.dp),
                    colors = CardDefaults.cardColors(containerColor = Color(0xFF111827)),
                    border = BorderStroke(1.5.dp, Color(0xFFF59E0B).copy(alpha = 0.5f))
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(
                                Brush.horizontalGradient(
                                    listOf(Color(0xFF1E1B4B), Color(0xFF0F172A), Color(0xFF064E3B))
                                )
                            )
                            .padding(20.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Surface(
                                    color = Color(0xFFF59E0B).copy(alpha = 0.2f),
                                    shape = CircleShape,
                                    border = BorderStroke(1.dp, Color(0xFFF59E0B).copy(alpha = 0.6f)),
                                    modifier = Modifier.size(46.dp)
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                        Text("👑", fontSize = 22.sp)
                                    }
                                }
                                Spacer(Modifier.width(12.dp))
                                Column {
                                    Text(
                                        text = "The Principal Master KeyGen",
                                        color = Color.White,
                                        fontWeight = FontWeight.Black,
                                        fontSize = 15.sp
                                    )
                                    Text(
                                        text = "لوحة إصدار التراخيص الحصرية للمالك",
                                        color = Color(0xFFFBBF24),
                                        fontSize = 11.5.sp,
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                            }

                            Surface(
                                color = Color(0xFF10B981).copy(alpha = 0.2f),
                                shape = RoundedCornerShape(10.dp),
                                border = BorderStroke(1.dp, Color(0xFF10B981).copy(alpha = 0.4f))
                            ) {
                                Text(
                                    text = "محمي بالبصمة 🔒",
                                    color = Color(0xFF34D399),
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                                )
                            }
                        }
                    }
                }
            }

            // 2-Tab Mode Switcher: KeyGen vs Cloud Schools Remote Control
            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    val tabs = listOf(
                        0 to "🔑 توليد الأكواد",
                        1 to "☁️ إدارة السحابة"
                    )
                    tabs.forEach { (idx, title) ->
                        val selected = activeTab == idx
                        Surface(
                            onClick = { activeTab = idx },
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(14.dp),
                            color = if (selected) Color(0xFFF59E0B) else Color(0xFF111827),
                            border = BorderStroke(
                                1.2.dp,
                                if (selected) Color(0xFFFBBF24) else Color(0xFF374151)
                            )
                        ) {
                            Text(
                                text = title,
                                color = if (selected) Color(0xFF0F172A) else Color(0xFFD1D5DB),
                                fontWeight = FontWeight.Black,
                                fontSize = 13.sp,
                                textAlign = TextAlign.Center,
                                modifier = Modifier.padding(vertical = 11.dp)
                            )
                        }
                    }
                }
            }

            if (activeTab == 1) {
                item {
                    CloudControlSection()
                }
            }

            // Generator Form Card
            if (activeTab == 0) item {
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = Color(0xFF111827)),
                    border = BorderStroke(1.dp, Color(0xFF1F2937))
                ) {
                    Column(
                        modifier = Modifier.padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Text(
                            text = "⚡ توليد ترخيص أو مفتاح ملاك جديد",
                            color = Color.White,
                            fontWeight = FontWeight.Black,
                            fontSize = 14.sp
                        )

                        // Quick 3-Button Selector: School / Primary Staffing / Secondary Staffing
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            val quickItems = listOf(
                                Triple(ProductType.THE_PRINCIPAL_DESKTOP, "🏛️ مدرسة", Color(0xFF2563EB)),
                                Triple(ProductType.DIRECTORATE_PRIMARY_STAFFING, "📘 ملاك ابتدائي", Color(0xFFD97706)),
                                Triple(ProductType.DIRECTORATE_SECONDARY_STAFFING, "🎓 ملاك ثانوي", Color(0xFF7C3AED))
                            )
                            quickItems.forEach { (prod, label, accentColor) ->
                                val isSel = selectedProduct == prod
                                Surface(
                                    onClick = {
                                        selectedProduct = prod
                                        if (clientName.isBlank() || clientName == "ملاك التعليم الابتدائي" || clientName == "ملاك التعليم الثانوي الموحد") {
                                            if (prod == ProductType.DIRECTORATE_PRIMARY_STAFFING) {
                                                clientName = "ملاك التعليم الابتدائي"
                                            } else if (prod == ProductType.DIRECTORATE_SECONDARY_STAFFING) {
                                                clientName = "ملاك التعليم الثانوي الموحد"
                                            } else if (clientName == "ملاك التعليم الابتدائي" || clientName == "ملاك التعليم الثانوي الموحد") {
                                                clientName = ""
                                            }
                                        }
                                    },
                                    color = if (isSel) accentColor.copy(alpha = 0.28f) else Color(0xFF1F2937),
                                    shape = RoundedCornerShape(12.dp),
                                    border = BorderStroke(if (isSel) 2.dp else 1.dp, if (isSel) accentColor else Color(0xFF374151)),
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Column(
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                        modifier = Modifier.padding(vertical = 10.dp, horizontal = 4.dp)
                                    ) {
                                        Text(
                                            text = label,
                                            color = Color.White,
                                            fontSize = 11.5.sp,
                                            fontWeight = FontWeight.Black,
                                            textAlign = TextAlign.Center
                                        )
                                        Text(
                                            text = if (prod == ProductType.THE_PRINCIPAL_DESKTOP) "BOSS-L1" else "${prod.code}-${prod.defaultTier}",
                                            color = if (isSel) Color(0xFFFDE68A) else Color(0xFF9CA3AF),
                                            fontSize = 9.5.sp,
                                            fontFamily = FontFamily.Monospace,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                }
                            }
                        }

                        // Product Selection Dropdown
                        Column {
                            Text("البرنامج أو التطبيق المستهدف:", color = Color(0xFF9CA3AF), fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                            Spacer(Modifier.height(4.dp))
                            ExposedDropdownMenuBox(
                                expanded = isProductDropdownExpanded,
                                onExpandedChange = { isProductDropdownExpanded = !isProductDropdownExpanded }
                            ) {
                                OutlinedTextField(
                                    value = selectedProduct.titleAr,
                                    onValueChange = {},
                                    readOnly = true,
                                    trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = isProductDropdownExpanded) },
                                    modifier = Modifier
                                        .menuAnchor()
                                        .fillMaxWidth(),
                                    shape = RoundedCornerShape(12.dp),
                                    colors = OutlinedTextFieldDefaults.colors(
                                        focusedBorderColor = Color(0xFFF59E0B),
                                        unfocusedBorderColor = Color(0xFF374151),
                                        focusedTextColor = Color.White,
                                        unfocusedTextColor = Color.White,
                                        focusedContainerColor = Color(0xFF030712),
                                        unfocusedContainerColor = Color(0xFF030712)
                                    )
                                )
                                ExposedDropdownMenu(
                                    expanded = isProductDropdownExpanded,
                                    onDismissRequest = { isProductDropdownExpanded = false }
                                ) {
                                    ProductType.values().forEach { prod ->
                                        DropdownMenuItem(
                                            text = { Text(prod.titleAr, fontWeight = FontWeight.Bold, fontSize = 12.sp) },
                                            onClick = {
                                                selectedProduct = prod
                                                isProductDropdownExpanded = false
                                            }
                                        )
                                    }
                                }
                            }
                        }

                        // Mandatory Provider Organizational Stamp (18 Fixed Provinces -> 23 Fixed General Directorates -> Dynamic Sub-Directorates)
                        if (selectedProduct == ProductType.THE_PRINCIPAL_DESKTOP ||
                            selectedProduct == ProductType.DIRECTORATE_PRIMARY_STAFFING ||
                            selectedProduct == ProductType.DIRECTORATE_SECONDARY_STAFFING
                        ) {
                            Surface(
                                shape = RoundedCornerShape(14.dp),
                                color = Color(0xFF0F172A),
                                border = BorderStroke(1.2.dp, Color(0xFF0EA5E9).copy(alpha = 0.55f)),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(
                                    modifier = Modifier.padding(12.dp),
                                    verticalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    Text(
                                        text = "🏛️ الهرمية الوطنية الإلزامية المختومة داخل الكود *",
                                        color = Color(0xFF38BDF8),
                                        fontSize = 11.5.sp,
                                        fontWeight = FontWeight.Black
                                    )

                                    // 1. Fixed Province Picker (18 Provinces + Ministry for Staffing)
                                    Column {
                                        Text(
                                            text = "1. المحافظة (ثابتة وطنية) *:",
                                            color = Color(0xFFCBD5E1),
                                            fontSize = 11.sp,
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
                                                shape = RoundedCornerShape(10.dp),
                                                colors = OutlinedTextFieldDefaults.colors(
                                                    focusedBorderColor = Color(0xFF38BDF8),
                                                    unfocusedBorderColor = Color(0xFF334155),
                                                    focusedTextColor = Color.White,
                                                    unfocusedTextColor = Color.White,
                                                    focusedContainerColor = Color(0xFF030712),
                                                    unfocusedContainerColor = Color(0xFF030712)
                                                )
                                            )
                                            ExposedDropdownMenu(
                                                expanded = isProvinceDropdownExpanded,
                                                onDismissRequest = { isProvinceDropdownExpanded = false }
                                            ) {
                                                availableProvinces.forEach { prov ->
                                                    DropdownMenuItem(
                                                        text = {
                                                            Text(
                                                                text = prov.nameAr,
                                                                fontWeight = FontWeight.Bold,
                                                                fontSize = 12.sp
                                                            )
                                                        },
                                                        onClick = {
                                                            selectedProvince = prov
                                                            val firstGd = prov.generalDirectorates.first()
                                                            selectedGeneralDirectorate = firstGd
                                                            selectedDistrict = if (firstGd.code == "IQ") {
                                                                OrgHierarchyRegistry.NATIONAL_ALL_OPTION
                                                            } else {
                                                                null
                                                            }
                                                            isProvinceDropdownExpanded = false
                                                        }
                                                    )
                                                }
                                            }
                                        }
                                    }

                                    // 2. Fixed General Directorate (Auto-selected for 17 provinces; dropdown for Baghdad's 6 GDs)
                                    if (selectedGeneralDirectorate.code != "IQ") {
                                        Column {
                                            Text(
                                                text = "2. المديرية العامة للتربية (ثابتة وطنية) *:",
                                                color = Color(0xFFCBD5E1),
                                                fontSize = 11.sp,
                                                fontWeight = FontWeight.Bold
                                            )
                                            Spacer(Modifier.height(4.dp))
                                            if (availableGeneralDirectorates.size > 1) {
                                                ExposedDropdownMenuBox(
                                                    expanded = isGdDropdownExpanded,
                                                    onExpandedChange = { isGdDropdownExpanded = !isGdDropdownExpanded }
                                                ) {
                                                    OutlinedTextField(
                                                        value = "${selectedGeneralDirectorate.nameAr} (${selectedGeneralDirectorate.code})",
                                                        onValueChange = {},
                                                        readOnly = true,
                                                        trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = isGdDropdownExpanded) },
                                                        modifier = Modifier.menuAnchor().fillMaxWidth(),
                                                        shape = RoundedCornerShape(10.dp),
                                                        colors = OutlinedTextFieldDefaults.colors(
                                                            focusedBorderColor = Color(0xFF38BDF8),
                                                            unfocusedBorderColor = Color(0xFF334155),
                                                            focusedTextColor = Color.White,
                                                            unfocusedTextColor = Color.White,
                                                            focusedContainerColor = Color(0xFF030712),
                                                            unfocusedContainerColor = Color(0xFF030712)
                                                        )
                                                    )
                                                    ExposedDropdownMenu(
                                                        expanded = isGdDropdownExpanded,
                                                        onDismissRequest = { isGdDropdownExpanded = false }
                                                    ) {
                                                        availableGeneralDirectorates.forEach { gd ->
                                                            DropdownMenuItem(
                                                                text = {
                                                                    Text(
                                                                        text = "${gd.nameAr} [${gd.code}]",
                                                                        fontWeight = FontWeight.Bold,
                                                                        fontSize = 12.sp
                                                                    )
                                                                },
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
                                                    shape = RoundedCornerShape(10.dp),
                                                    color = Color(0xFF030712),
                                                    border = BorderStroke(1.dp, Color(0xFF1E3A8A)),
                                                    modifier = Modifier.fillMaxWidth()
                                                ) {
                                                    Text(
                                                        text = "${selectedGeneralDirectorate.nameAr}  [${selectedGeneralDirectorate.code}]",
                                                        color = Color(0xFF93C5FD),
                                                        fontSize = 12.sp,
                                                        fontWeight = FontWeight.Bold,
                                                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 12.dp)
                                                    )
                                                }
                                            }
                                        }
                                    }

                                    // 3. Dynamic Sub-Directorate / District Picker (Fetched live from Supabase + Add New Button!)
                                    if (selectedGeneralDirectorate.code != "IQ") {
                                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Text(
                                                    text = if (selectedProduct == ProductType.THE_PRINCIPAL_DESKTOP)
                                                        "3. المديرية الفرعية التابعة لها *:"
                                                    else
                                                        "3. نطاق الملاك (فرعية أو الكل) *:",
                                                    color = Color(0xFFCBD5E1),
                                                    fontSize = 11.sp,
                                                    fontWeight = FontWeight.Bold
                                                )
                                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                                    Surface(
                                                        onClick = {
                                                            loadSubDirectoratesFor(selectedGeneralDirectorate.code, forceRefresh = true)
                                                        },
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
                                                        color = Color(0xFF0284C7),
                                                        border = BorderStroke(1.dp, Color(0xFF38BDF8))
                                                    ) {
                                                        Text(
                                                            text = "+ إضافة مديرية فرعية",
                                                            color = Color.White,
                                                            fontSize = 10.5.sp,
                                                            fontWeight = FontWeight.Black,
                                                            modifier = Modifier.padding(horizontal = 9.dp, vertical = 4.dp)
                                                        )
                                                    }
                                                }
                                            }

                                            if (subsLoadError != null) {
                                                Text(
                                                    text = "⚠️ $subsLoadError",
                                                    color = Color(0xFFFCA5A5),
                                                    fontSize = 10.5.sp,
                                                    fontWeight = FontWeight.Bold
                                                )
                                            } else if (!isLoadingSubs && currentDynamicSubs.isEmpty()) {
                                                Text(
                                                    text = "💡 لم تُضَف مديريات فرعية بعد لـ (${selectedGeneralDirectorate.shortNameAr}) — اضغط (+ إضافة مديرية فرعية) أعلاه لإنشائها وحفظها في السحابة فوراً.",
                                                    color = Color(0xFFFDE68A),
                                                    fontSize = 10.5.sp,
                                                    fontWeight = FontWeight.Bold
                                                )
                                            }

                                            ExposedDropdownMenuBox(
                                                expanded = isDistDropdownExpanded,
                                                onExpandedChange = { isDistDropdownExpanded = !isDistDropdownExpanded }
                                            ) {
                                                OutlinedTextField(
                                                    value = selectedDistrict?.let { "${it.nameAr} (${it.code})" }
                                                        ?: if (isLoadingSubs) "جاري تحميل المديريات الفرعية..." else "اختر المديرية الفرعية (إلزامي)...",
                                                    onValueChange = {},
                                                    readOnly = true,
                                                    trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = isDistDropdownExpanded) },
                                                    modifier = Modifier.menuAnchor().fillMaxWidth(),
                                                    shape = RoundedCornerShape(10.dp),
                                                    colors = OutlinedTextFieldDefaults.colors(
                                                        focusedBorderColor = if (selectedDistrict == null) Color(0xFFF59E0B) else Color(0xFF10B981),
                                                        unfocusedBorderColor = if (selectedDistrict == null) Color(0xFFF59E0B) else Color(0xFF10B981),
                                                        focusedTextColor = if (selectedDistrict == null) Color(0xFFFBBF24) else Color.White,
                                                        unfocusedTextColor = if (selectedDistrict == null) Color(0xFFFBBF24) else Color.White,
                                                        focusedContainerColor = Color(0xFF030712),
                                                        unfocusedContainerColor = Color(0xFF030712)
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
                                                                    text = "+ إضافة أول مديرية فرعية لـ ${selectedGeneralDirectorate.shortNameAr}",
                                                                    color = Color(0xFF0284C7),
                                                                    fontWeight = FontWeight.Black,
                                                                    fontSize = 12.sp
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
                                                                text = {
                                                                    Text(
                                                                        text = "${dist.nameAr} [${dist.code}]",
                                                                        fontWeight = FontWeight.Bold,
                                                                        fontSize = 12.sp
                                                                    )
                                                                },
                                                                onClick = {
                                                                    selectedDistrict = dist
                                                                    isDistDropdownExpanded = false
                                                                    if (selectedProduct == ProductType.DIRECTORATE_PRIMARY_STAFFING ||
                                                                        selectedProduct == ProductType.DIRECTORATE_SECONDARY_STAFFING
                                                                    ) {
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

                        // Client Name Input
                        Column {
                            Text("اسم المدرسة المستفيدة أو المستلم:", color = Color(0xFF9CA3AF), fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                            Spacer(Modifier.height(4.dp))
                            OutlinedTextField(
                                value = clientName,
                                onValueChange = { clientName = it },
                                placeholder = { Text("مثال: ثانوية المتفوقين للبنين", color = Color(0xFF4B5563), fontSize = 12.sp) },
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(12.dp),
                                colors = OutlinedTextFieldDefaults.colors(
                                    focusedBorderColor = Color(0xFFF59E0B),
                                    unfocusedBorderColor = Color(0xFF374151),
                                    focusedTextColor = Color.White,
                                    unfocusedTextColor = Color.White,
                                    focusedContainerColor = Color(0xFF030712),
                                    unfocusedContainerColor = Color(0xFF030712)
                                )
                            )
                        }

                        // Client Phone Input
                        Column {
                            Text("رقم الهاتف (لإرسال الكود فوراً):", color = Color(0xFF9CA3AF), fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                            Spacer(Modifier.height(4.dp))
                            OutlinedTextField(
                                value = clientPhone,
                                onValueChange = { clientPhone = it },
                                placeholder = { Text("078XXXXXXXX أو 077XXXXXXXX", color = Color(0xFF4B5563), fontSize = 12.sp) },
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(12.dp),
                                colors = OutlinedTextFieldDefaults.colors(
                                    focusedBorderColor = Color(0xFFF59E0B),
                                    unfocusedBorderColor = Color(0xFF374151),
                                    focusedTextColor = Color.White,
                                    unfocusedTextColor = Color.White,
                                    focusedContainerColor = Color(0xFF030712),
                                    unfocusedContainerColor = Color(0xFF030712)
                                )
                            )
                        }

                        // Payment Method
                        Column {
                            Text("طريقة الدفع والحوالة:", color = Color(0xFF9CA3AF), fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                            Spacer(Modifier.height(6.dp))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                paymentOptions.take(2).forEach { method ->
                                    val isSelected = selectedPayment.startsWith(method.take(6))
                                    Surface(
                                        onClick = { selectedPayment = method },
                                        color = if (isSelected) Color(0xFF059669).copy(alpha = 0.3f) else Color(0xFF1F2937),
                                        shape = RoundedCornerShape(10.dp),
                                        border = BorderStroke(1.dp, if (isSelected) Color(0xFF10B981) else Color(0xFF374151)),
                                        modifier = Modifier.weight(1f)
                                    ) {
                                        Text(
                                            text = method,
                                            color = if (isSelected) Color(0xFF6EE7B7) else Color(0xFF9CA3AF),
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.Bold,
                                            textAlign = TextAlign.Center,
                                            modifier = Modifier.padding(vertical = 8.dp, horizontal = 4.dp)
                                        )
                                    }
                                }
                            }
                        }

                        // Notes Input
                        Column {
                            Text("ملاحظات إضافية (اختياري):", color = Color(0xFF9CA3AF), fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                            Spacer(Modifier.height(4.dp))
                            OutlinedTextField(
                                value = notes,
                                onValueChange = { notes = it },
                                placeholder = { Text("المحافظة، اسم المدير، تفاصيل الحوالة...", color = Color(0xFF4B5563), fontSize = 12.sp) },
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(12.dp),
                                colors = OutlinedTextFieldDefaults.colors(
                                    focusedBorderColor = Color(0xFFF59E0B),
                                    unfocusedBorderColor = Color(0xFF374151),
                                    focusedTextColor = Color.White,
                                    unfocusedTextColor = Color.White,
                                    focusedContainerColor = Color(0xFF030712),
                                    unfocusedContainerColor = Color(0xFF030712)
                                )
                            )
                        }

                        Spacer(Modifier.height(4.dp))

                        // Generate Button
                        Button(
                            onClick = {
                                val needsOrgStamp = selectedProduct == ProductType.THE_PRINCIPAL_DESKTOP ||
                                    selectedProduct == ProductType.DIRECTORATE_PRIMARY_STAFFING ||
                                    selectedProduct == ProductType.DIRECTORATE_SECONDARY_STAFFING

                                if (needsOrgStamp && selectedDistrict == null) {
                                    Toast.makeText(context, "يرجى اختيار المحافظة والقسم التربوي (حقل إلزامي لختم الكود بدون أخطاء) 🏛️", Toast.LENGTH_LONG).show()
                                    return@Button
                                }
                                if (clientName.trim().isEmpty()) {
                                    Toast.makeText(context, "يرجى كتابة اسم المدرسة أو الجهة المستفيدة أولاً", Toast.LENGTH_SHORT).show()
                                    return@Button
                                }
                                val govCode = if (needsOrgStamp) selectedGeneralDirectorate.code else null
                                val distCode = if (needsOrgStamp) selectedDistrict?.code else null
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
                                    governorateCode = govCode.orEmpty(),
                                    governorateName = if (needsOrgStamp) selectedGeneralDirectorate.nameAr else "",
                                    districtCode = distCode.orEmpty(),
                                    districtName = if (needsOrgStamp) selectedDistrict?.nameAr.orEmpty() else ""
                                )
                                storage.saveLicense(newRecord)
                                generatedLicense = newRecord
                                refreshHistory()
                                Toast.makeText(context, "تم توليد وحفظ كود التفعيل الموحد بنجاح 💎", Toast.LENGTH_SHORT).show()
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF059669)),
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(48.dp)
                        ) {
                            Icon(Icons.Default.Bolt, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text("توليد كود التفعيل الموحد لمرة واحدة 💎", fontSize = 13.sp, fontWeight = FontWeight.Black)
                        }
                    }
                }
            }

            // Generated Result Card (if present)
            if (activeTab == 0) generatedLicense?.let { lic ->
                item {
                    Card(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(20.dp),
                        colors = CardDefaults.cardColors(containerColor = Color(0xFF064E3B).copy(alpha = 0.3f)),
                        border = BorderStroke(1.5.dp, Color(0xFF10B981))
                    ) {
                        Column(
                            modifier = Modifier.padding(18.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text("✓ تم توليد الكود بنجاح للمدرسة:", color = Color(0xFF6EE7B7), fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                Surface(
                                    color = Color(0xFF10B981).copy(alpha = 0.2f),
                                    shape = RoundedCornerShape(8.dp)
                                ) {
                                    Text(lic.productCode, color = Color(0xFF34D399), fontSize = 10.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp))
                                }
                            }

                            Text(
                                text = lic.clientName,
                                color = Color.White,
                                fontWeight = FontWeight.Black,
                                fontSize = 15.sp
                            )

                            if (lic.governorateName.isNotBlank()) {
                                Surface(
                                    color = Color(0xFF0EA5E9).copy(alpha = 0.18f),
                                    shape = RoundedCornerShape(10.dp),
                                    border = BorderStroke(1.dp, Color(0xFF38BDF8).copy(alpha = 0.4f))
                                ) {
                                    Text(
                                        text = "🏛️ مختوم: ${lic.governorateName}${if (lic.districtName.isNotBlank()) " — ${lic.districtName}" else ""}",
                                        color = Color(0xFF7DD3FC),
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Bold,
                                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                                    )
                                }
                            }

                            // Glowing Key Box
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(Color(0xFF030712))
                                    .border(1.dp, Color(0xFFF59E0B).copy(alpha = 0.5f), RoundedCornerShape(12.dp))
                                    .padding(vertical = 12.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(
                                    text = lic.licenseKey,
                                    color = Color(0xFFFDE047),
                                    fontFamily = FontFamily.Monospace,
                                    fontWeight = FontWeight.Black,
                                    fontSize = 17.sp,
                                    letterSpacing = 2.sp
                                )
                            }

                            // Action: WhatsApp Direct
                            Button(
                                onClick = { openWhatsApp(lic) },
                                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF25D366)),
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier.fillMaxWidth().height(44.dp)
                            ) {
                                Icon(Icons.Default.Send, contentDescription = null, tint = Color(0xFF052E16), modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(8.dp))
                                Text("مشاركة الكود والرسالة عبر WhatsApp 💬", color = Color(0xFF052E16), fontSize = 12.sp, fontWeight = FontWeight.Black)
                            }

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                OutlinedButton(
                                    onClick = {
                                        clipboardManager.setText(AnnotatedString(lic.licenseKey))
                                        Toast.makeText(context, "تم نسخ الكود فقط للحافظة", Toast.LENGTH_SHORT).show()
                                    },
                                    shape = RoundedCornerShape(12.dp),
                                    colors = ButtonDefaults.outlinedButtonColors(contentColor = Color(0xFFFBBF24)),
                                    border = BorderStroke(1.dp, Color(0xFFFBBF24).copy(alpha = 0.6f)),
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Icon(Icons.Default.ContentCopy, contentDescription = null, modifier = Modifier.size(14.dp))
                                    Spacer(Modifier.width(4.dp))
                                    Text("نسخ الكود", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                }

                                OutlinedButton(
                                    onClick = {
                                        val fullMsg = buildShareMessage(lic)
                                        clipboardManager.setText(AnnotatedString(fullMsg))
                                        Toast.makeText(context, "تم نسخ الرسالة الكاملة مع روابط التنزيل", Toast.LENGTH_SHORT).show()
                                    },
                                    shape = RoundedCornerShape(12.dp),
                                    colors = ButtonDefaults.outlinedButtonColors(contentColor = Color(0xFFE2E8F0)),
                                    border = BorderStroke(1.dp, Color(0xFF4B5563)),
                                    modifier = Modifier.weight(1.3f)
                                ) {
                                    Icon(Icons.Default.Share, contentDescription = null, modifier = Modifier.size(14.dp))
                                    Spacer(Modifier.width(4.dp))
                                    Text("نسخ الرسالة كاملة", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                    }
                }
            }

            // History Header & Search
            if (activeTab == 0) item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "📋 سجل التراخيص الصادرة (${historyList.size})",
                        color = Color.White,
                        fontWeight = FontWeight.Black,
                        fontSize = 13.5.sp
                    )

                    if (historyList.isNotEmpty()) {
                        TextButton(
                            onClick = {
                                val csv = storage.exportAsCsv()
                                shareGeneric(csv)
                            }
                        ) {
                            Icon(Icons.Default.FileDownload, contentDescription = null, tint = Color(0xFF38BDF8), modifier = Modifier.size(14.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("تصدير CSV", color = Color(0xFF38BDF8), fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }

            // Search Box
            if (activeTab == 0 && historyList.isNotEmpty()) {
                item {
                    OutlinedTextField(
                        value = searchQuery,
                        onValueChange = { searchQuery = it },
                        placeholder = { Text("بحث باسم المدرسة، الكود، أو رقم الهاتف...", color = Color(0xFF4B5563), fontSize = 11.sp) },
                        leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, tint = Color(0xFF6B7280), modifier = Modifier.size(18.dp)) },
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(12.dp),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = Color(0xFF38BDF8),
                            unfocusedBorderColor = Color(0xFF1F2937),
                            focusedTextColor = Color.White,
                            unfocusedTextColor = Color.White,
                            focusedContainerColor = Color(0xFF111827),
                            unfocusedContainerColor = Color(0xFF111827)
                        )
                    )
                }
            }

            // Filtered List of Issued Licenses
            val filteredList = if (searchQuery.trim().isEmpty()) {
                historyList
            } else {
                historyList.filter {
                    it.clientName.contains(searchQuery, ignoreCase = true) ||
                    it.licenseKey.contains(searchQuery, ignoreCase = true) ||
                    it.clientPhone.contains(searchQuery)
                }
            }

            if (activeTab == 0) {
                if (filteredList.isEmpty()) {
                    item {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 24.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = if (historyList.isEmpty()) "لم يتم إصدار أي تراخيص بعد." else "لا توجد نتائج مطابقة للبحث.",
                                color = Color(0xFF6B7280),
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }
                } else {
                    items(filteredList, key = { it.id }) { item ->
                        Card(
                            modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(16.dp),
                        colors = CardDefaults.cardColors(containerColor = Color(0xFF111827)),
                        border = BorderStroke(1.dp, Color(0xFF1F2937))
                    ) {
                        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(item.clientName, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                                Surface(
                                    color = Color(0xFF38BDF8).copy(alpha = 0.15f),
                                    shape = RoundedCornerShape(6.dp)
                                ) {
                                    Text(item.productCode, color = Color(0xFF38BDF8), fontSize = 10.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp))
                                }
                            }

                            Text(
                                text = item.licenseKey,
                                color = Color(0xFFFBBF24),
                                fontFamily = FontFamily.Monospace,
                                fontWeight = FontWeight.Bold,
                                fontSize = 12.5.sp
                            )

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "${item.paymentMethod} • ${item.formattedDate}",
                                    color = Color(0xFF6B7280),
                                    fontSize = 10.5.sp
                                )

                                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                    IconButton(
                                        onClick = { openWhatsApp(item) },
                                        modifier = Modifier.size(28.dp)
                                    ) {
                                        Icon(Icons.Default.Send, contentDescription = "واتساب", tint = Color(0xFF25D366), modifier = Modifier.size(16.dp))
                                    }

                                    IconButton(
                                        onClick = {
                                            clipboardManager.setText(AnnotatedString(item.licenseKey))
                                            Toast.makeText(context, "تم نسخ الكود", Toast.LENGTH_SHORT).show()
                                        },
                                        modifier = Modifier.size(28.dp)
                                    ) {
                                        Icon(Icons.Default.ContentCopy, contentDescription = "نسخ", tint = Color(0xFF9CA3AF), modifier = Modifier.size(16.dp))
                                    }

                                    IconButton(
                                        onClick = {
                                            storage.deleteLicense(item.id)
                                            refreshHistory()
                                        },
                                        modifier = Modifier.size(28.dp)
                                    ) {
                                        Icon(Icons.Default.Delete, contentDescription = "حذف", tint = Color(0xFFEF4444), modifier = Modifier.size(16.dp))
                                    }
                                }
                            }
                        }
                    }
                }
            }
            }
        }
    }

    // Dynamic Sub-Directorate Creation Dialog (Saves directly to Supabase `org_units` via `create_sub_directorate` RPC)
    if (showAddSubDialog && selectedGeneralDirectorate.code != "IQ") {
        AlertDialog(
            onDismissRequest = { if (!isCreatingSub) showAddSubDialog = false },
            containerColor = Color(0xFF0F172A),
            titleContentColor = Color.White,
            textContentColor = Color(0xFFE2E8F0),
            title = {
                Text(
                    text = "➕ إضافة مديرية فرعية جديدة",
                    fontWeight = FontWeight.Black,
                    fontSize = 15.sp
                )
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
                        placeholder = { Text("مثال: مديرية تربية الخالص، قسم تربية الزبير...", color = Color(0xFF64748B), fontSize = 11.5.sp) },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(10.dp),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = Color(0xFF38BDF8),
                            unfocusedBorderColor = Color(0xFF334155),
                            focusedTextColor = Color.White,
                            unfocusedTextColor = Color.White,
                            focusedContainerColor = Color(0xFF030712),
                            unfocusedContainerColor = Color(0xFF030712)
                        )
                    )
                    Text(
                        text = "سيمنح النظام رمزاً قياسياً فريداً (D01, D02...) تلقائياً في السحابة ويمنع التكرار الإملائي.",
                        color = Color(0xFF94A3B8),
                        fontSize = 10.5.sp
                    )
                    if (addSubError != null) {
                        Text(
                            text = "⚠️ $addSubError",
                            color = Color(0xFFFCA5A5),
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold
                        )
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
                                    "تم تسجيل (${created.nameAr}) بالرمز [${created.code}] بنجاح ✓",
                                    Toast.LENGTH_LONG
                                ).show()
                            }.onFailure { err ->
                                addSubError = err.message ?: "تعذر حفظ المديرية الفرعية في السحابة"
                            }
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF0284C7)),
                    shape = RoundedCornerShape(10.dp)
                ) {
                    Text(
                        text = if (isCreatingSub) "جاري الحفظ..." else "حفظ في السحابة ✓",
                        fontWeight = FontWeight.Black,
                        fontSize = 12.sp
                    )
                }
            },
            dismissButton = {
                TextButton(
                    enabled = !isCreatingSub,
                    onClick = { showAddSubDialog = false }
                ) {
                    Text("إلغاء", color = Color(0xFF94A3B8), fontWeight = FontWeight.Bold)
                }
            }
        )
    }
}
