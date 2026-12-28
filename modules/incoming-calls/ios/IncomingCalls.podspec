Pod::Spec.new do |s|
  s.name           = 'IncomingCalls'
  s.version        = '1.0.0'
  s.summary        = 'Incoming voice calls with CallKit and PushKit'
  s.license        = 'UNLICENSED'
  s.author         = 'Blood Donation'
  s.homepage       = 'https://blooddonation.pk'
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  # The audio engine of react-native-webrtc: CallKit decides when it may use the microphone
  s.dependency 'JitsiWebRTC'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.swift'
end
