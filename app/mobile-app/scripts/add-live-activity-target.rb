# Adds the countdown Live Activity's widget extension to a freshly prebuilt ios/
# project (modules/request-countdown). ios/ is generated on every build, so the
# target is added by the iOS workflows rather than kept in the repo.
#
#   ruby scripts/add-live-activity-target.rb ios/<App>.xcodeproj
#
# Env: IOS_WIDGET_BUNDLE_ID IOS_WIDGET_PROFILE_NAME IOS_TEAM_ID IOS_BUILD_NUMBER
# (fetch-ios-signing.mjs and the workflow). Run after `pod install`, so that no
# pod is linked into the widget. Only this script switches Live Activities on in
# the app, so a build without the widget never reports a push-to-start token.
require 'fileutils'
require 'xcodeproj'

NAME = 'CountdownWidget'
project_path = File.expand_path(ARGV.fetch(0))
ios_dir = File.dirname(project_path)
module_dir = File.expand_path('../modules/request-countdown', __dir__)

project = Xcodeproj::Project.open(project_path)
app = project.targets.find { |t| t.product_type == 'com.apple.product-type.application' }
abort("No application target in #{project_path}") unless app
release = app.build_configurations.find { |c| c.name == 'Release' }
abort("No Release configuration on #{app.name}") unless release

app_plist_path = File.join(ios_dir, release.build_settings.fetch('INFOPLIST_FILE'))
app_plist = Xcodeproj::Plist.read_from_path(app_plist_path)
# A tap on the card opens the app by its own URL scheme.
# `duncit` for the member app, `duncit<studio>` for a studio app (app.json / variants.js).
schemes = app_plist.fetch('CFBundleURLTypes').flat_map { |type| type.fetch('CFBundleURLSchemes', []) }
scheme = schemes.find { |candidate| candidate.start_with?('duncit') }
abort("#{app.name} has no duncit URL scheme") unless scheme

widget_dir = File.join(ios_dir, NAME)
FileUtils.mkdir_p(widget_dir)
sources = [
  File.join(module_dir, 'widget', 'CountdownWidget.swift'),
  File.join(module_dir, 'ios', 'CountdownAttributes.swift'),
]
sources.each { |source| FileUtils.cp(source, widget_dir) }
Xcodeproj::Plist.write_to_path(
  {
    'CFBundleDevelopmentRegion' => '$(DEVELOPMENT_LANGUAGE)',
    'CFBundleDisplayName' => app_plist['CFBundleDisplayName'] || app.name,
    'CFBundleExecutable' => '$(EXECUTABLE_NAME)',
    'CFBundleIdentifier' => '$(PRODUCT_BUNDLE_IDENTIFIER)',
    'CFBundleInfoDictionaryVersion' => '6.0',
    'CFBundleName' => '$(PRODUCT_NAME)',
    'CFBundlePackageType' => '$(PRODUCT_BUNDLE_PACKAGE_TYPE)',
    # Apple refuses an extension whose versions differ from the app's.
    'CFBundleShortVersionString' => app_plist.fetch('CFBundleShortVersionString'),
    'CFBundleVersion' => ENV.fetch('IOS_BUILD_NUMBER'),
    'DuncitScheme' => scheme,
    'NSExtension' => { 'NSExtensionPointIdentifier' => 'com.apple.widgetkit-extension' },
  },
  File.join(widget_dir, 'Info.plist')
)

widget = project.new_target(:app_extension, NAME, :ios, '16.4')
group = project.main_group.new_group(NAME, NAME)
widget.add_file_references(sources.map { |source| group.new_file(File.basename(source)) })
widget.build_configurations.each do |config|
  config.build_settings.merge!(
    'PRODUCT_BUNDLE_IDENTIFIER' => ENV.fetch('IOS_WIDGET_BUNDLE_ID'),
    'PRODUCT_NAME' => '$(TARGET_NAME)',
    'INFOPLIST_FILE' => "#{NAME}/Info.plist",
    'GENERATE_INFOPLIST_FILE' => 'NO',
    'MARKETING_VERSION' => release.build_settings.fetch('MARKETING_VERSION', '1.0'),
    'SWIFT_VERSION' => '5.0',
    'TARGETED_DEVICE_FAMILY' => '1,2',
    'SKIP_INSTALL' => 'YES',
    'APPLICATION_EXTENSION_API_ONLY' => 'YES',
    'LD_RUNPATH_SEARCH_PATHS' => [
      '$(inherited)',
      '@executable_path/Frameworks',
      '@executable_path/../../Frameworks',
    ],
    'CODE_SIGN_STYLE' => 'Manual',
    'DEVELOPMENT_TEAM' => ENV.fetch('IOS_TEAM_ID'),
    'CODE_SIGN_IDENTITY' => 'Apple Distribution',
    'CODE_SIGN_IDENTITY[sdk=iphoneos*]' => 'Apple Distribution',
    'PROVISIONING_PROFILE_SPECIFIER' => ENV.fetch('IOS_WIDGET_PROFILE_NAME')
  )
end

embed = app.new_copy_files_build_phase('Embed Foundation Extensions')
embed.symbol_dst_subfolder_spec = :plug_ins
embed.add_file_reference(widget.product_reference).settings = { 'ATTRIBUTES' => ['RemoveHeadersOnCopy'] }
# Straight after resources: after the pods' script phases Xcode reports a build cycle.
app.build_phases.move(embed, app.build_phases.index(app.resources_build_phase) + 1)
app.add_dependency(widget)

project.save
# Last: the app only says it supports Live Activities once the widget is in.
app_plist['NSSupportsLiveActivities'] = true
Xcodeproj::Plist.write_to_path(app_plist, app_plist_path)
puts "Added #{NAME} (#{ENV.fetch('IOS_WIDGET_BUNDLE_ID')}) to #{app.name}"
