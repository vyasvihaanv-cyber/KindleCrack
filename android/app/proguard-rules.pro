# KindleCrack ProGuard rules
-keepattributes *Annotation*
-keepclassmembers class * {
    @kotlinx.serialization.SerialName <fields>;
}
-dontwarn com.jcraft.jsch.**
-dontwarn org.tukaani.xz.**
