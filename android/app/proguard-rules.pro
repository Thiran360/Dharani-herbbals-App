# Add project specific ProGuard rules here.
# By default, the flags in this file are appended to flags specified
# in /usr/local/Cellar/android-sdk/24.3.3/tools/proguard/proguard-android.txt
# You can edit the include path and order by changing the proguardFiles
# directive in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# Preserve line numbers and source file names for Play Console crash deobfuscation
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

# Keep custom React Native native modules and @ReactMethod bindings
-keep class com.dharani.** { *; }
-keepclassmembers class * extends com.facebook.react.bridge.BaseJavaModule {
    *;
}
-keepclassmembers class * extends com.facebook.react.bridge.ReactContextBaseJavaModule {
    *;
}
-keep class * implements com.facebook.react.ReactPackage { *; }

# Keep Google Play Services SMS Retriever / User Consent APIs
-keep class com.google.android.gms.auth.api.phone.** { *; }
-dontwarn com.google.android.gms.**
