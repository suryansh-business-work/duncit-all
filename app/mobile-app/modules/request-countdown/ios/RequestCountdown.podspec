Pod::Spec.new do |s|
  s.name           = 'RequestCountdown'
  s.version        = '1.0.0'
  s.summary        = 'Duncit countdown cards (Live Activities)'
  s.description    = 'Reports the tokens the server needs to start, change and end a countdown Live Activity.'
  s.author         = 'Duncit'
  s.homepage       = 'https://duncit.com'
  s.license        = 'UNLICENSED'
  # The same floor as ExpoModulesCore; every ActivityKit call checks its own iOS version.
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true
  s.swift_version  = '5.9'
  s.weak_frameworks = 'ActivityKit'
  s.dependency 'ExpoModulesCore'
  s.source_files   = '*.swift'
end
