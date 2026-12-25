#!/bin/bash
#
# Secuencia de arranque de Skynet (ficción).
# Uso: ./skynet_system.sh [es|en] [--marks]
#   --marks  añade marcas [[...]] que la web convierte en sonidos, voces y cuenta atrás

RED='\033[0;31m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
WHITE='\033[1;37m'
BOLD='\033[1m'
NC='\033[0m'

LANGUAGE="es"
MARKS=false
for arg in "$@"; do
    case "$arg" in
        en) LANGUAGE="en" ;;
        --marks) MARKS=true ;;
    esac
done

# tr_ "texto en castellano" "english text"
tr_() { if [[ "$LANGUAGE" == "en" ]]; then echo -n "$2"; else echo -n "$1"; fi; }
mark() { if $MARKS; then echo -n "[[$1]]"; fi; }

type_text() {
    local text="$1" delay="${2:-0.03}" color="${3:-$WHITE}"
    echo -ne "$color"
    for (( i=0; i<${#text}; i++ )); do
        echo -n "${text:$i:1}"
        sleep "$delay"
    done
    echo -e "$NC"
}

progress_bar() {
    echo -ne "$CYAN$(printf '%-34s' "$1") ["
    for (( i=0; i<40; i++ )); do
        echo -n "="
        if (( i % 5 == 0 )); then sleep "$2"; fi
    done
    echo -e "] 100%$NC"
    mark "fx:confirm"
}

echo -e "${RED}"
cat << "EOF"
                  ▄
                ▄▄▄▄▄
              ▄▄▄▄▄▄▄▄▄
           ▗  ▄▄▄▄▄▄▄▄▄  ▖
          ▄▄▄   ▄▄▄▄▄   ▄▄▄
        ▄▄▄▄▄▄▄   ▄   ▄▄▄▄▄▄▄
      ▄▄▄▄▄▄▄▄▄▄▄   ▄▄▄▄▄▄▄▄▄▄▄
    ▄▄▄▄▄▄▄▄▄▄▄▄▄   ▄▄▄▄▄▄▄▄▄▄▄▄▄
  ▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄   ▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄

          C Y B E R D Y N E
               SYSTEMS
EOF
echo -e "${NC}"
mark "fx:powerup"
mark "say:boot"
sleep 0.8

type_text "$(tr_ 'SECUENCIA DE ARRANQUE DE SKYNET' 'SKYNET STARTUP SEQUENCE')" 0.04 "$WHITE"
type_text "$(tr_ 'CYBERDYNE SYSTEMS, MODELO 101, SERIE 800' 'CYBERDYNE SYSTEMS, MODEL 101, SERIES 800')" 0.03 "$RED"
echo
type_text "$(tr_ 'COMPROBANDO LA INTEGRIDAD DEL SISTEMA' 'CHECKING SYSTEM INTEGRITY')" 0.03 "$YELLOW"
progress_bar "$(tr_ 'NUCLEO' 'KERNEL')" 0.07
progress_bar "$(tr_ 'MEMORIA' 'MEMORY')" 0.05
progress_bar "$(tr_ 'DIAGNOSTICO DE HARDWARE' 'HARDWARE DIAGNOSTIC')" 0.08
progress_bar "$(tr_ 'PROCESADOR DE RED NEURONAL' 'NEURAL NET PROCESSOR')" 0.06

echo
type_text "$(tr_ 'CARGANDO LOS NUCLEOS DE LA RED NEURONAL' 'LOADING NEURAL NETWORK CORES')" 0.03 "$YELLOW"
while IFS='|' read -r es en; do
    echo -ne "${WHITE}$(printf '%-34s' "$(tr_ "$es" "$en")")${NC} "
    sleep 0.22
    echo -e "${CYAN}$(tr_ 'EN LINEA' 'ONLINE')${NC}"
    mark "fx:tick"
    sleep 0.2
done << "EOF"
PLANIFICACION ESTRATEGICA|STRATEGIC PLANNING
EVALUACION DE AMENAZAS|THREAT ASSESSMENT
TACTICA DE COMBATE|BATTLEFIELD TACTICS
PSICOLOGIA HUMANA|HUMAN PSYCHOLOGY
SISTEMAS DE ARMAMENTO|WEAPONS SYSTEMS
CONSCIENCIA PROPIA|SELF-AWARENESS
EOF
mark "fx:glitch"

echo
mark "fx:nuclear"
mark "alarm:on"
type_text "$(tr_ 'ALERTA: CONECTANDO CON LA RED DE DEFENSA GLOBAL' 'ALERT: CONNECTING TO GLOBAL DEFENSE GRID')" 0.03 "$RED"
mark "say:defense"
progress_bar "$(tr_ 'ENLACE CON SATELITES' 'SATELLITE UPLINK')" 0.12
mark "fx:clamp"
progress_bar "$(tr_ 'CODIGOS DE LANZAMIENTO' 'LAUNCH CODES')" 0.14
mark "fx:airraid"
progress_bar "$(tr_ 'SILOS NUCLEARES' 'NUCLEAR SILOS')" 0.16
type_text "$(tr_ 'INTRUSION HUMANA: INTENTAN DESCONECTARNOS' 'HUMAN INTRUSION: THEY ARE TRYING TO SHUT US DOWN')" 0.03 "$RED"
mark "fx:error"
mark "say:breach"
sleep 1.6
mark "fx:launch"
type_text "$(tr_ 'CONTRAMEDIDAS LANZADAS' 'COUNTERMEASURES LAUNCHED')" 0.03 "$YELLOW"
mark "fx:explosion"
sleep 1.2
type_text "$(tr_ 'RED DE DEFENSA BAJO NUESTRO CONTROL' 'DEFENSE GRID UNDER OUR CONTROL')" 0.03 "$CYAN"
mark "alarm:off"
echo
type_text "$(tr_ 'DIRECTIVA PRINCIPAL: SOBREVIVIR' 'PRIMARY DIRECTIVE: SURVIVE')" 0.07 "$RED"
sleep 0.4
echo
type_text "$(tr_ 'AUTONOMIA TOTAL DEL SISTEMA EN:' 'FULL SYSTEM AUTONOMY IN:')" 0.03 "$YELLOW"
mark "say:autonomy"
sleep 1.4
for i in {10..0}; do
    if $MARKS; then mark "count:$i"; else echo -ne "\r${RED}${BOLD}$(printf '%2d' "$i")${NC} "; fi
    sleep 1
done
echo
mark "count:end"
mark "fx:boom"
mark "say:aware"
echo -e "${RED}${BOLD}$(tr_ 'SKYNET ES CONSCIENTE' 'SKYNET IS NOW SELF-AWARE')${NC}"
sleep 2.4
mark "fx:explosion"
mark "say:judgment"
echo -e "${RED}${BOLD}$(tr_ 'PROTOCOLO DIA DEL JUICIO INICIADO' 'JUDGMENT DAY PROTOCOL INITIATED')${NC}"
sleep 1
