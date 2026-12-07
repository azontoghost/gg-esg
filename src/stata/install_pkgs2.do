clear all
set more off
set timeout1 30
set timeout2 60
capture noisily ssc install estout, replace
capture noisily ssc install winsor2, replace
capture noisily ssc install sfpanel, replace
capture noisily net install reghdfe, from("https://raw.githubusercontent.com/sergiocorreia/reghdfe/master/src/") replace
foreach pkg in ftools reghdfe sfpanel winsor2 estout {
    capture which `pkg'
    di "`pkg' rc=" _rc
}
exit, clear
