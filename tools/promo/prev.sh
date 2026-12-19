#!/bin/bash
# 미리 보기 (작게, 몇 장에 한 장): prev.sh 맵 장면들 [몇 장에 한 장] [열수] → /tmp/promo/p_<첫 장면>.jpg
D=$(cd "$(dirname "$0")" && pwd); O=${PROMO:-/tmp/promo}; M=$1; L=$2; E=${3:-6}; C=${4:-6}; rm -rf $O/pv; mkdir -p $O/pv
python3 $D/film.py $M $L --w 640 --h 360 --every $E --out pv; python3 $D/sheet.py $O/p_${L%%,*}.jpg $C $((1920/C)) $(for s in ${L//,/ }; do ls $O/pv/${s}_*.jpg; done)
