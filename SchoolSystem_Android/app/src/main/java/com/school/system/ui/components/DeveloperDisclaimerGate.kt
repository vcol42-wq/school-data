package com.school.system.ui.components

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Security
import androidx.compose.material.icons.filled.SupportAgent
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.net.URLEncoder

private const val DISCLAIMER_PREFS = "the_principal_disclaimer_prefs"
private const val DISCLAIMER_KEY_V1 = "accepted_dev_disclaimer_v1"
const val DEVELOPER_CONTACT_EMAIL = "vcol42@gmail.com"
const val DEVELOPER_WHATSAPP_CHANNEL = "https://whatsapp.com/channel/0029Vb9C7bs0QeaggKCbuI0J"

object DeveloperDisclaimerStore {
    fun isAccepted(context: Context): Boolean {
        return context.getSharedPreferences(DISCLAIMER_PREFS, Context.MODE_PRIVATE)
            .getBoolean(DISCLAIMER_KEY_V1, false)
    }

    fun markAccepted(context: Context) {
        context.getSharedPreferences(DISCLAIMER_PREFS, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(DISCLAIMER_KEY_V1, true)
            .putLong("${DISCLAIMER_KEY_V1}_ts", System.currentTimeMillis())
            .apply()
    }
}

@Composable
fun DeveloperDisclaimerScreen(
    onAccepted: () -> Unit
) {
    val context = LocalContext.current
    var isChecked by remember { mutableStateOf(false) }

    fun openEmail() {
        try {
            val intent = Intent(Intent.ACTION_SENDTO).apply {
                data = Uri.parse("mailto:$DEVELOPER_CONTACT_EMAIL")
                putExtra(Intent.EXTRA_SUBJECT, "تواصل ودعم فني — منظومة The Principal")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        } catch (_: Exception) {
            Toast.makeText(context, "البريد الإلكتروني للمطوّر: $DEVELOPER_CONTACT_EMAIL", Toast.LENGTH_LONG).show()
        }
    }

    fun openWhatsApp() {
        try {
            val chIntent = Intent(Intent.ACTION_VIEW, Uri.parse(DEVELOPER_WHATSAPP_CHANNEL)).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(chIntent)
        } catch (_: Exception) {
            Toast.makeText(context, "يرجى التأكد من تثبيت واتساب", Toast.LENGTH_SHORT).show()
        }
    }

    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    Brush.verticalGradient(
                        listOf(Color(0xFF0B1120), Color(0xFF0F172A), Color(0xFF172554))
                    )
                )
                .statusBarsPadding()
                .navigationBarsPadding()
                .padding(18.dp),
            contentAlignment = Alignment.Center
        ) {
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(24.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                elevation = CardDefaults.cardElevation(defaultElevation = 14.dp)
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .verticalScroll(rememberScrollState())
                ) {
                    // Header
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(
                                Brush.horizontalGradient(
                                    listOf(Color(0xFF0F172A), Color(0xFF1E3A8A), Color(0xFF2563EB))
                                )
                            )
                            .padding(20.dp)
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Surface(
                                color = Color(0xFF34D399).copy(alpha = 0.2f),
                                shape = RoundedCornerShape(14.dp),
                                border = BorderStroke(1.dp, Color(0xFF34D399).copy(alpha = 0.5f)),
                                modifier = Modifier.size(48.dp)
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Icon(
                                        imageVector = Icons.Default.Security,
                                        contentDescription = null,
                                        tint = Color(0xFF6EE7B7),
                                        modifier = Modifier.size(26.dp)
                                    )
                                }
                            }
                            Column {
                                Text(
                                    text = "اتفاقية الاستخدام وسياسة الخصوصية",
                                    color = Color.White,
                                    fontWeight = FontWeight.Black,
                                    fontSize = 17.sp
                                )
                                Text(
                                    text = "منظومة الإدارة المدرسية الذكية — The Principal",
                                    color = Color(0xFFBFDBFE),
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 12.sp
                                )
                            }
                        }
                    }

                    // Body
                    Column(
                        modifier = Modifier.padding(20.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        // Calm, Reassuring Official Usage Agreement Card
                        Surface(
                            color = Color(0xFFF0F9FF),
                            shape = RoundedCornerShape(16.dp),
                            border = BorderStroke(1.2.dp, Color(0xFFBAE6FD))
                        ) {
                            Column(
                                modifier = Modifier.padding(16.dp),
                                verticalArrangement = Arrangement.spacedBy(9.dp)
                            ) {
                                Text(
                                    text = "مرحباً بك في منظومة الإدارة المدرسية الذكية",
                                    color = Color(0xFF0369A1),
                                    fontWeight = FontWeight.Black,
                                    fontSize = 13.sp
                                )
                                Text(
                                    text = "صُمّمت منظومة The Principal لتكون أداةً إداريةً وإشرافيةً مساعدة تسهّل عمل المدرسة والكادر التدريسي والطلبة، وتخضع للتطوير والتحسين المستمر لخدمتكم بأفضل صورة.",
                                    color = Color(0xFF0F172A),
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 13.5.sp,
                                    lineHeight = 22.sp
                                )
                                Text(
                                    text = "• حماية الخصوصية: نلتزم بحماية بياناتكم، ولا يتطلب التطبيق إدخال أي معلومات شخصية حساسة كأرقام الهواتف أو الوثائق الرسمية أو الحسابات المالية.",
                                    color = Color(0xFF334155),
                                    fontWeight = FontWeight.Medium,
                                    fontSize = 12.5.sp,
                                    lineHeight = 20.sp
                                )
                                Text(
                                    text = "• نطاق العمل الرسمي: يعمل التطبيق كنظام تنظيمي ومساعد، وتبقى السجلات الورقية الرسمية في المدرسة هي المرجع الأساسي للتدقيق والاعتماد، كما يتولى المستخدم مسؤولية حفظ رموز الدخول الخاصة به.",
                                    color = Color(0xFF334155),
                                    fontWeight = FontWeight.Medium,
                                    fontSize = 12.5.sp,
                                    lineHeight = 20.sp
                                )
                                HorizontalDivider(color = Color(0xFFBAE6FD))
                                Text(
                                    text = "مع خالص التقدير والاحترام — فريق تطوير المنظومة",
                                    color = Color(0xFF1E3A8A),
                                    fontWeight = FontWeight.Black,
                                    fontSize = 12.5.sp
                                )
                            }
                        }

                        // Easy Contact Card (Email & WhatsApp)
                        Surface(
                            color = Color(0xFFF8FAFC),
                            shape = RoundedCornerShape(16.dp),
                            border = BorderStroke(1.dp, Color(0xFFE2E8F0))
                        ) {
                            Column(
                                modifier = Modifier.padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Text(
                                    text = "للتواصل المباشر مع المطوّر ($DEVELOPER_CONTACT_EMAIL):",
                                    color = Color(0xFF334155),
                                    fontWeight = FontWeight.Black,
                                    fontSize = 12.sp
                                )
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Button(
                                        onClick = { openEmail() },
                                        modifier = Modifier.weight(1f),
                                        shape = RoundedCornerShape(12.dp),
                                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF2563EB))
                                    ) {
                                        Icon(Icons.Default.Email, contentDescription = null, modifier = Modifier.size(16.dp))
                                        Spacer(Modifier.width(6.dp))
                                        Text("البريد", fontWeight = FontWeight.Black, fontSize = 12.sp)
                                    }
                                    Button(
                                        onClick = { openWhatsApp() },
                                        modifier = Modifier.weight(1f),
                                        shape = RoundedCornerShape(12.dp),
                                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF059669))
                                    ) {
                                        Icon(Icons.Default.SupportAgent, contentDescription = null, modifier = Modifier.size(16.dp))
                                        Spacer(Modifier.width(6.dp))
                                        Text("قناة الواتساب", fontWeight = FontWeight.Black, fontSize = 12.sp)
                                    }
                                }
                            }
                        }

                        // Mandatory Checkbox Row
                        Surface(
                            color = Color(0xFFEFF6FF),
                            shape = RoundedCornerShape(14.dp),
                            border = BorderStroke(1.5.dp, if (isChecked) Color(0xFF2563EB) else Color(0xFFBFDBFE)),
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { isChecked = !isChecked }
                        ) {
                            Row(
                                modifier = Modifier.padding(12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Checkbox(
                                    checked = isChecked,
                                    onCheckedChange = { isChecked = it },
                                    colors = CheckboxDefaults.colors(checkedColor = Color(0xFF2563EB))
                                )
                                Text(
                                    text = "قرأت شروط الاستخدام وسياسة الخصوصية أعلاه وأوافق عليها للمتابعة.",
                                    color = Color(0xFF0F172A),
                                    fontWeight = FontWeight.Black,
                                    fontSize = 13.sp,
                                    lineHeight = 20.sp
                                )
                            }
                        }

                        // Accept Button (Disabled until checked)
                        Button(
                            onClick = {
                                if (isChecked) {
                                    DeveloperDisclaimerStore.markAccepted(context)
                                    onAccepted()
                                }
                            },
                            enabled = isChecked,
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(52.dp),
                            shape = RoundedCornerShape(14.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = Color(0xFF2563EB),
                                disabledContainerColor = Color(0xFFCBD5E1),
                                disabledContentColor = Color(0xFF64748B)
                            )
                        ) {
                            Icon(Icons.Default.CheckCircle, contentDescription = null, modifier = Modifier.size(20.dp))
                            Spacer(Modifier.width(8.dp))
                            Text(
                                text = "أوافق — متابعة وفتح التطبيق",
                                fontWeight = FontWeight.Black,
                                fontSize = 15.sp,
                                textAlign = TextAlign.Center
                            )
                        }
                    }
                }
            }
        }
    }
}
