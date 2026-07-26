Pod::Spec.new do |s|
  s.name           = 'WorkoutLiveActivity'
  s.version        = '1.0.0'
  s.summary        = 'Bridges the in-progress workout to an iOS Live Activity.'
  s.description    = 'Local module wrapping ActivityKit start/update/end for the workout Live Activity.'
  s.license        = 'MIT'
  s.author         = ''
  s.homepage       = 'https://github.com/mfleckser/Git-Gains'
  s.platforms      = {
    :ios => '16.4'
  }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = "**/*.{h,m,swift}"
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
